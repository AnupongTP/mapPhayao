// The "ถาม" tab: who may ask, what is sent to Hermes, and the background work.
// Jobs live in memory; rows left behind by a restart expire in askStore.expireStale.
const crypto = require("node:crypto");
const sharp = require("sharp");
const parcelService = require("./parcelService");
const { askError } = require("./askStore");
const { createRetriever, buildSearchQuery } = require("./askRetrieval");
const { fixedReply, buildPhotoMessages, parsePhotoTerms, buildAnswerMessages, parseAnswer } = require("./askPrompt");

const MAX_TEXT = 1000;
const MAX_RUNNING = 2;
const MAX_WAITING = 10;
const MAX_WAIT_MS = 120_000;
const PHOTO_TIMEOUT_MS = 45_000;
const ANSWER_TIMEOUT_MS = 90_000;
const PHOTO_ONLY = "ช่วยดูรูปนี้ให้หน่อย";
const CROPS = { rice: "ข้าว", maize: "ข้าวโพดเลี้ยงสัตว์" };
const WORK = { fertilizer: "ใส่ปุ๋ย", spray: "พ่นยา", water: "ให้น้ำ", weed: "กำจัดวัชพืช", other: "งานอื่น" };
const WATER = { rain: "น้ำฝน", irrigation: "ระบบชลประทาน", surface: "แม่น้ำ / ลำห้วย / คลองธรรมชาติ", pond: "สระ / บ่อกักเก็บน้ำ",
  groundwater: "น้ำบาดาล", other: "อื่น ๆ" };

function limitOf(value, fallback) {
  const number = Number(value);
  return String(value ?? "").trim() && Number.isInteger(number) && number >= 0 ? number : fallback;
}

// One photo at a time for the whole server: large phone photos decoded together can exhaust its memory.
let photoQueue = Promise.resolve();
function normalizeAskImages(files) {
  if (!files.length) return Promise.resolve([]);
  const work = photoQueue.then(() => decodePhotos(files));
  photoQueue = work.catch(() => {});
  return work;
}

async function decodePhotos(files) {
  const urls = [];
  for (const file of files) {
    try {
      const options = { failOn: "error", limitInputPixels: 40_000_000 };
      const { format } = await sharp(file.buffer, options).metadata();
      if (!["jpeg", "png", "webp", "heif"].includes(format)) throw new Error("format");
      const bytes = await sharp(file.buffer, options).rotate()
        .resize(1280, 1280, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80 }).toBuffer();
      urls.push(`data:image/jpeg;base64,${bytes.toString("base64")}`);
    } catch {
      throw askError(415, "ASK_PHOTO", "เปิดรูปนี้ไม่ได้ ลองเลือกรูปอื่น");
    }
  }
  return urls;
}

function createAskService({ store, hermes, photos = null, retriever = null, env = process.env, now = Date.now, logger = console,
  getParcel = parcelService.getOwnedParcelById }) {
  const setting = (name) => String(env[name] ?? "").trim();
  const limits = { perUser: limitOf(env.ASK_DAILY_PER_USER, 50), total: limitOf(env.ASK_DAILY_TOTAL, 1000) };
  const testers = new Set(setting("ASK_TESTER_USER_IDS").split(",").map((id) => id.trim()).filter(Boolean));
  const waiting = [];
  let running = 0;
  let idle = [];
  let articles = retriever;

  function access(userId) {
    if (!["HERMES_API_URL", "HERMES_API_KEY", "HERMES_MODEL_ROUTE"].every(setting)) return "closed";
    if (setting("ASK_MODE") === "on") return "on";
    return setting("ASK_MODE") === "testers" && testers.has(userId) ? "on" : "closed";
  }

  function requireAccess(userId) {
    if (access(userId) !== "on") throw askError(403, "ASK_CLOSED", "ยังไม่เปิดให้ใช้");
  }

  async function getRetriever() {
    if (articles) return articles;
    const rows = await store.loadArticles();
    const loaded = createRetriever(rows);
    if (rows.length) articles = loaded;
    return loaded;
  }

  async function loadFacts(userId, parcelId) {
    if (!parcelId) return { facts: null, cropType: null };
    const parcel = await getParcel(parcelId, userId);
    const { cycle, activities } = await store.planning(userId, parcelId);
    const today = new Date(now() + 7 * 3600_000).toISOString().slice(0, 10);
    // Same rule as the plan tab: a season planted on the parcel's date follows that date.
    const usesPlan = cycle?.plantedDate && cycle.plantedDateSource !== "parcel";
    const planted = usesPlan ? cycle.plantedDate : parcel.plantingDate;
    const plantedDate = planted && planted <= today ? planted : null;
    const cropType = usesPlan ? cycle.cropType : parcel.cropType;
    return { cropType, facts: {
      parcelName: parcel.parcelName, crop: CROPS[cropType] || cropType,
      variety: (usesPlan && cycle.varietyName) || parcel.riceVariety, areaRai: parcel.areaRai, plantedDate,
      daysSincePlanting: plantedDate ? Math.round((Date.parse(today) - Date.parse(plantedDate)) / 86_400_000) : null,
      waterSources: (parcel.waterSources || []).map((source) => WATER[source]).filter(Boolean),
      activities: activities.map(({ date, type }) => ({ date, type: WORK[type] || WORK.other })),
    } };
  }

  async function answer(job) {
    const { userId, message, images } = job;
    const ref = crypto.createHmac("sha256", setting("HERMES_API_KEY"))
      .update(`${userId}:${message.parcelId || "general"}`).digest("hex").slice(0, 24);
    const { facts, cropType } = await loadFacts(userId, message.parcelId);
    const history = await store.history(userId, message.parcelId, message.id);
    let photoTerms = "";
    if (images.length) {
      try {
        const text = await hermes.complete({ timeoutMs: PHOTO_TIMEOUT_MS, messages: buildPhotoMessages({ ref, question: message.question, images }) });
        job.reached = true;
        photoTerms = parsePhotoTerms(text);
      } catch (error) {
        // The answer call still gets the photos, so only the search loses words.
        job.reached = job.reached || error?.reached === true;
      }
    }
    let passages = [];
    try {
      const query = buildSearchQuery({ question: message.question, previousQuestion: history.at(-1)?.question, photoTerms, cropType });
      passages = (await getRetriever()).search(query, 3).results;
    } catch (error) {
      logger.error("ask-search-failed", { id: message.id, code: error?.code || "unknown" });
    }
    const reply = await hermes.complete({ timeoutMs: ANSWER_TIMEOUT_MS,
      messages: buildAnswerMessages({ ref, question: message.question, images, history, facts, passages }) });
    job.reached = true;
    return parseAnswer(reply, passages);
  }

  async function run(job) {
    const { message } = job;
    const startedAt = now();
    let code = "answered";
    try {
      if (startedAt - job.queuedAt > MAX_WAIT_MS) throw askError(503, "busy", "busy");
      if (!await store.markRunning(message.id, message.attempts)) return;
      const result = await answer(job);
      if (!await store.finish(message.id, message.attempts, result)) code = "dropped";
      else if (job.images.length) photos?.save(message.id, job.images);
    } catch (error) {
      code = ["timeout", "busy"].includes(error?.code) ? error.code : "unavailable";
      const refund = !job.reached && error?.reached !== true;
      await store.fail(message.id, message.attempts, code, { refund }).catch(() => {});
    }
    logger.info("ask", { id: message.id, status: code, ms: now() - startedAt, photos: job.images.length });
  }

  function next() {
    while (running < MAX_RUNNING && waiting.length) {
      running += 1;
      run(waiting.shift()).catch(() => {}).finally(() => { running -= 1; next(); });
    }
    if (!running && !waiting.length) idle.splice(0).forEach((resolve) => resolve());
  }

  async function enqueue(userId, message, images) {
    if (waiting.length >= MAX_WAITING) {
      await store.fail(message.id, message.attempts, "busy", { refund: true });
      return { ...message, status: "failed", errorCode: "busy" };
    }
    waiting.push({ userId, message, images, queuedAt: now(), reached: false });
    next();
    return message;
  }

  async function getThread(userId, parcelId) {
    if (access(userId) !== "on") return { enabled: false, messages: [], remaining: 0 };
    if (parcelId) await getParcel(parcelId, userId);
    await store.expireStale(userId);
    return { enabled: true, messages: await store.listThread(userId, parcelId), remaining: await store.remaining(userId, limits.perUser) };
  }

  async function ask(userId, { clientMessageId, parcelId, text, files }) {
    requireAccess(userId);
    // PostgreSQL text cannot hold NUL.
    const typed = String(text ?? "").replaceAll("\u0000", "").trim();
    if ([...typed].length > MAX_TEXT) throw askError(400, "ASK_TEXT", "พิมพ์ได้ไม่เกิน 1,000 ตัวอักษร");
    if (!typed && !files.length) throw askError(400, "ASK_TEXT", "พิมพ์คำถามหรือแนบรูปก่อน");
    if (parcelId) await getParcel(parcelId, userId);
    const question = typed || PHOTO_ONLY;
    const fixed = fixedReply(question, files.length);
    if (fixed) {
      const message = await store.saveFixedAnswer({ userId, parcelId, clientMessageId, question, answer: fixed });
      return { message, remaining: await store.remaining(userId, limits.perUser) };
    }
    await store.expireStale(userId);
    if (files.length) await store.precheck({ userId, clientMessageId, perUser: limits.perUser });
    const images = await normalizeAskImages(files);
    await store.purgeOld(userId);
    const { message, created } = await store.createQuestion({ userId, parcelId, clientMessageId, question, imageCount: images.length, ...limits });
    const current = created ? await enqueue(userId, message, images) : message;
    return { message: current, remaining: await store.remaining(userId, limits.perUser) };
  }

  async function retry(userId, id, files) {
    requireAccess(userId);
    await store.expireStale(userId);
    if (files.length) await store.precheck({ userId, clientMessageId: null, perUser: limits.perUser });
    const images = await normalizeAskImages(files);
    const message = await store.retryQuestion({ userId, id, imageCount: images.length, ...limits });
    return { message: await enqueue(userId, message, images), remaining: await store.remaining(userId, limits.perUser) };
  }

  async function clear(userId, parcelId) {
    requireAccess(userId);
    await store.clearThread(userId, parcelId);
  }

  async function rate(userId, id, rating) {
    requireAccess(userId);
    await store.rate(userId, id, rating);
    return { rating };
  }

  async function photo(userId, id) {
    requireAccess(userId);
    if (!photos) throw askError(404, "ASK_PHOTO_GONE", "ไม่พบรูปนี้แล้ว");
    return photos.read(userId, id);
  }

  const whenIdle = () => !running && !waiting.length ? Promise.resolve() : new Promise((resolve) => idle.push(resolve));

  return { access, getThread, ask, retry, rate, clear, photo, whenIdle };
}

module.exports = { createAskService, normalizeAskImages };
