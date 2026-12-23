// The "ถาม" tab's conversation: one thread per parcel plus a general one.
// Talks only to our own backend. Photos kept with old questions are read through it, only when seen.
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && root.document) root.ProtoAsk = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  const POLL_MS = 2500;
  const SLOW_MS = 20000;
  const LOAD_TIMEOUT_MS = 20000;
  const SEND_TIMEOUT_MS = 90000;
  const MAX_PHOTOS = 3;
  const MAX_READS = 2;
  const MAX_BYTES = 12 * 1024 * 1024;
  // The slash after .th matters: it keeps out look-alike hosts.
  const SOURCE_SITE = /^https?:\/\/([a-z0-9-]+\.)+(go|ac)\.th\//i;
  const SEND_FAILED = "ส่งไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วกดส่งอีกครั้ง";
  const ERRORS = { timeout: "AI ตอบช้ากว่าปกติ", busy: "ตอนนี้มีคนถามเยอะ" };
  const UNAVAILABLE = "ตอนนี้ AI ใช้ไม่ได้ คำถามยังอยู่";
  // Every question here must find an article (backend/test/askSuggestions.test.js). By crop, then growth stage 0-4.
  const SUGGESTIONS = Object.freeze({
    rice: [
      ["เตรียมดินปลูกข้าวยังไง", "ไถกลบฟางข้าวแทนการเผาทำยังไง", "ปลูกปุ๋ยพืชสดก่อนทำนายังไง"],
      ["หลังปักดำข้าวควรให้น้ำเท่าไร", "คุมหญ้าข้าวนกในนายังไง", "หอยเชอรี่กินต้นข้าวทำยังไง"],
      ["ข้าวใบเหลืองเกิดจากอะไร", "ข้าวแตกกอใส่ปุ๋ยยังไง", "ข้าวเป็นโรคไหม้ทำยังไง"],
      ["หนอนกอในนาข้าวดูยังไง", "ข้าวออกรวงแล้วเมล็ดด่างเกิดจากอะไร", "เพลี้ยกระโดดสีน้ำตาลลงนาข้าวทำยังไง"],
      ["เก็บเกี่ยวข้าวตอนไหนดี", "ลดความชื้นข้าวเปลือกยังไง", "เก็บข้าวเปลือกในฉางยังไง"],
    ],
    maize: [
      ["ปลูกข้าวโพดดินแบบไหนดี", "ข้าวโพดปลูกระยะห่างเท่าไร", "ปลูกข้าวโพดหลังนาช่วงไหนดี"],
      ["ฝนตกน้ำขังในแปลงข้าวโพดทำยังไง", "กำจัดวัชพืชในไร่ข้าวโพดตอนไหน"],
      ["ข้าวโพดเป็นโรคราน้ำค้างทำยังไง", "ข้าวโพดเป็นโรคใบไหม้แผลใหญ่ดูยังไง"],
      ["ข้าวโพดออกไหมต้องการน้ำแค่ไหน", "ข้าวโพดฝักเน่าเกิดจากอะไร"],
      ["เก็บเกี่ยวข้าวโพดตอนไหนดี", "เก็บข้าวโพดยังไงไม่ให้เกิดสารพิษอะฟลาทอกซิน"],
    ],
    general: ["ข้าวใบเหลืองเกิดจากอะไร", "ไถกลบฟางข้าวแทนการเผาทำยังไง", "ปลูกข้าวโพดหลังนาช่วงไหนดี", "ปลูกปอเทืองในนาข้าวยังไง"],
  });
  const suggestionsFor = ({ crop, stage }) => SUGGESTIONS[crop]?.[stage ?? 0] || SUGGESTIONS.general;
  const isPending = (message) => message.status === "queued" || message.status === "running";

  function createAsk({ apiBaseUrl, getToken, fetch, prepareFile, onChange, setTimer = setTimeout, clearTimer = clearTimeout, newId, objectUrls }) {
    let key = null;
    let status = "idle";
    let messages = [];
    let remaining = null;
    let photos = [];
    let photosOf = null;
    // Kept photos by id: an object URL, or "failed".
    let pictures = {};
    let reads = 0;
    const asked = new Map();
    const readers = [];
    let sending = false;
    let preparing = 0;
    let rateBusy = false;
    let notice = "";
    let active = false;
    let draft = null;
    let timer = null;
    // epoch: another account or thread. revision: the list changed here since a load began.
    let epoch = 0;
    let revision = 0;

    const getState = () => ({ key, status, messages, remaining, photos: photos.map(({ url }) => ({ url })), reused: photosOf !== null, photosOf, pictures: { ...pictures },
      sending, notice, pending: messages.some(isPending) });

    async function call(path, { method = "GET", body, json, timeoutMs = LOAD_TIMEOUT_MS, read = null } = {}) {
      const response = await fetch(`${apiBaseUrl()}/ask${path}`, { method, body: json ? JSON.stringify(json) : body,
        headers: { Authorization: `Bearer ${await getToken() || ""}`, ...(json ? { "Content-Type": "application/json" } : {}) },
        signal: AbortSignal.timeout(timeoutMs) });
      if (read && response.ok) return response[read]();
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw Object.assign(new Error("refused"), { status: response.status, shown: typeof data.error === "string" && response.status < 500 ? data.error : "", code: data.code });
      return data;
    }
    const threadPath = () => `/thread${key === "general" ? "" : `?parcelId=${encodeURIComponent(key)}`}`;

    function stopTimer() {
      if (timer !== null) clearTimer(timer);
      timer = null;
    }

    function schedule() {
      stopTimer();
      if (active && status === "ready" && messages.some(isPending)) timer = setTimer(() => { timer = null; void load(); }, POLL_MS);
    }

    async function load() {
      const [startEpoch, startRevision] = [epoch, revision];
      try {
        const data = await call(threadPath());
        if (epoch !== startEpoch) return;
        if (revision === startRevision) {
          status = data.enabled ? "ready" : "closed";
          messages = data.messages || [];
          remaining = data.remaining;
        }
      } catch (error) {
        if (epoch !== startEpoch) return;
        // A dropped connection keeps the last list; a deleted parcel or an ended login does not get better by asking again.
        if (status !== "ready" || [401, 403, 404].includes(error?.status)) status = "failed";
      }
      schedule();
      onChange();
    }

    function dropPhotos() {
      photos.forEach(({ url }) => objectUrls.revokeObjectURL(url));
      photos = [];
      photosOf = null;
    }

    // Drive is slow, so two at a time are enough; the rest wait their turn.
    async function readPhoto(id) {
      const startEpoch = epoch;
      if (reads >= MAX_READS) await new Promise((resolve) => readers.push(resolve));
      else reads += 1;
      try {
        if (epoch !== startEpoch) return;
        const blob = await call(`/photos/${encodeURIComponent(id)}`, { read: "blob", timeoutMs: SEND_TIMEOUT_MS });
        if (epoch === startEpoch) pictures[id] = objectUrls.createObjectURL(blob);
      } catch {
        if (epoch === startEpoch) pictures[id] = "failed";
      } finally {
        if (readers.length) readers.shift()(); else reads -= 1;
        if (epoch === startEpoch) { asked.delete(id); onChange(); }
      }
    }

    function loadPhoto(id) {
      if (asked.has(id)) return asked.get(id);
      if (pictures[id] && pictures[id] !== "failed") return Promise.resolve();
      if (!messages.some((message) => message.photos?.includes(id))) return Promise.resolve();
      const again = pictures[id] === "failed";
      delete pictures[id];
      asked.set(id, readPhoto(id));
      if (again) onChange();
      return asked.get(id);
    }

    function forget() {
      epoch += 1;
      stopTimer();
      dropPhotos();
      Object.values(pictures).filter((url) => url !== "failed").forEach((url) => objectUrls.revokeObjectURL(url));
      pictures = {};
      asked.clear();
      messages = [];
      remaining = null;
      sending = false;
      preparing = 0;
      notice = "";
      draft = null;
      status = "idle";
    }

    async function open(next) {
      if (next !== key) { forget(); key = next; } else if (active && ["loading", "ready", "closed"].includes(status)) return;
      active = true;
      if (status !== "ready") status = "loading";
      onChange();
      await load();
    }

    function close() {
      active = false;
      stopTimer();
    }

    function reset() {
      forget();
      key = null;
      active = false;
    }

    async function addPhotos(files) {
      if (sending || !files.length) return;
      const startEpoch = epoch;
      if (photosOf !== null) letGo();
      notice = "";
      preparing += 1;
      onChange();
      for (const file of files) {
        const ready = await prepareFile(file);
        if (epoch !== startEpoch) return;
        if (ready.size > MAX_BYTES) notice = "รูปภาพมีขนาดใหญ่เกิน 12 MB";
        else if (photos.length >= MAX_PHOTOS) notice = `แนบได้ไม่เกิน ${MAX_PHOTOS} รูป`;
        else photos.push({ file: ready, url: objectUrls.createObjectURL(ready) });
      }
      preparing -= 1;
      onChange();
    }

    function removePhoto(index) {
      if (sending || !photos[index]) return;
      objectUrls.revokeObjectURL(photos.splice(index, 1)[0].url);
      onChange();
    }

    // The question showed the phone's copy; the kept one takes its place.
    function letGo() {
      dropPhotos();
      if (active && status === "ready") void load();
    }

    function dropReused() {
      if (sending) return;
      letGo();
      onChange();
    }

    function refuse(text) {
      notice = text;
      onChange();
      return { ok: false };
    }

    // Shared by a new question and a retry: post, then show the returned row.
    async function post(path, body, arrived) {
      const startEpoch = epoch;
      const withPhotos = body.has("images");
      sending = true;
      notice = "";
      onChange();
      try {
        const data = await call(path, { method: "POST", body, timeoutMs: SEND_TIMEOUT_MS });
        if (epoch !== startEpoch) return { ok: false };
        revision += 1;
        const at = messages.findIndex((message) => message.id === data.message.id);
        messages = at < 0 ? [...messages, data.message] : messages.map((message, index) => index === at ? data.message : message);
        remaining = data.remaining;
        if (withPhotos) photosOf = data.message.id;
        draft = null;
        sending = false;
        schedule();
        onChange();
        return { ok: true };
      } catch (error) {
        if (epoch !== startEpoch) return { ok: false };
        if (error?.code === "ASK_CLOSED") status = "closed";
        else if (!error?.shown || error.code === "ASK_NOT_FOUND") {
          // The reply may be lost although the server took the question, so look before saying it failed.
          await load();
          if (epoch !== startEpoch) return { ok: false };
          const found = messages.find(arrived);
          if (found) {
            if (withPhotos) photosOf = found.id;
            draft = null;
            sending = false;
            onChange();
            return { ok: true };
          }
        }
        sending = false;
        return refuse(error?.shown || SEND_FAILED);
      }
    }

    async function send(text) {
      if (sending || status !== "ready") return { ok: false };
      if (preparing) return refuse("กำลังเตรียมรูป รอสักครู่");
      if (messages.some(isPending)) return refuse("รอคำตอบของคำถามก่อนหน้าก่อน");
      const question = String(text || "").trim();
      if (!question && !photos.length) return refuse("พิมพ์คำถามหรือแนบรูปก่อน");
      // The same content after a lost reply keeps its id, so it is never asked twice.
      const content = [question, ...photos.map(({ url }) => url)].join("\n");
      if (draft?.content !== content) draft = { content, id: newId() };
      const body = new FormData();
      body.append("clientMessageId", draft.id);
      if (key !== "general") body.append("parcelId", key);
      body.append("text", question);
      photos.forEach(({ file }) => body.append("images", file, file.name || "photo.jpg"));
      return post("/questions", body, (message) => message.clientMessageId === body.get("clientMessageId"));
    }

    async function retry(id) {
      const message = messages.find((item) => item.id === id);
      if (sending || !message || message.status !== "failed") return { ok: false };
      if (preparing) return refuse("กำลังเตรียมรูป รอสักครู่");
      const body = new FormData();
      if (message.imageCount) {
        if (!photos.length || (photosOf !== null && photosOf !== id)) return refuse("แนบรูปอีกครั้งแล้วส่งใหม่");
        photos.forEach(({ file }) => body.append("images", file, file.name || "photo.jpg"));
      }
      return post(`/questions/${encodeURIComponent(id)}/retry`, body, (item) => item.id === id && (item.status !== "failed" || item.attempts !== message.attempts));
    }

    async function rate(id, rating) {
      const message = messages.find((item) => item.id === id);
      if (!message || rateBusy) return;
      const startEpoch = epoch;
      const next = message.rating === rating ? null : rating;
      rateBusy = true;
      try {
        await call(`/questions/${encodeURIComponent(id)}/rating`, { method: "PUT", json: { rating: next } });
      } catch (error) {
        if (epoch === startEpoch) refuse(error?.shown || "บันทึกไม่สำเร็จ ลองอีกครั้ง");
        return;
      } finally {
        rateBusy = false;
      }
      if (epoch !== startEpoch) return;
      revision += 1;
      notice = "";
      messages = messages.map((item) => item.id === id ? { ...item, rating: next } : item);
      onChange();
    }

    async function clear() {
      const startEpoch = epoch;
      try {
        await call(threadPath(), { method: "DELETE" });
      } catch (error) {
        return epoch === startEpoch ? refuse(error?.shown || "ล้างไม่สำเร็จ ลองอีกครั้ง") : { ok: false };
      }
      if (epoch !== startEpoch) return { ok: false };
      const left = remaining;
      forget();
      status = "ready";
      remaining = left;
      onChange();
      return { ok: true };
    }

    return { open, close, reset, getState, addPhotos, removePhoto, dropReused, send, retry, rate, clear, loadPhoto };
  }

  function sourcesHtml(message, esc) {
    if (message.basis === "none") return "";
    if (message.basis !== "department") return `<p class="proto-small">ความรู้ทั่วไปของ AI ไม่ได้มาจากหน่วยงาน</p>`;
    const sources = (message.sources || []).filter(({ url }) => typeof url === "string" && SOURCE_SITE.test(url));
    const agencies = [...new Set(sources.map(({ agency }) => agency).filter(Boolean))].join(", ");
    const links = sources.map(({ title, url }) => `<a class="proto-source-chip" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)}</a>`).join("");
    return `<p class="proto-small">ที่มา: ${esc(agencies)}</p>${links ? `<div class="proto-source-list">${links}</div>` : ""}`;
  }

  function rateHtml(message, esc) {
    if (message.basis === "none") return "";
    const button = (rating, label) => `<button class="proto-button proto-button-neutral proto-rate-button" type="button" data-ask-rate="${rating}" data-ask-id="${esc(message.id)}" aria-pressed="${message.rating === rating}">${label}</button>`;
    return `<div class="proto-rate" role="group" aria-label="คำตอบนี้ตรงกับที่ถามไหม">${button("good", "ตรง")}${button("bad", "ไม่ตรง")}</div>`;
  }

  function replyHtml(message, { esc, now }) {
    if (isPending(message)) {
      const slow = now - Date.parse(message.queuedAt || message.createdAt) > SLOW_MS;
      return `<div class="proto-message proto-is-waiting">${slow ? "ยังหาคำตอบอยู่ รออีกสักครู่" : "กำลังหาคำตอบ…"}</div>`;
    }
    if (message.status === "failed") {
      return `<div class="proto-message proto-is-failed"><p>${esc(ERRORS[message.errorCode] || UNAVAILABLE)}</p><button class="proto-button proto-button-neutral" type="button" data-ask-retry="${esc(message.id)}">ลองใหม่</button></div>`;
    }
    return `<div class="proto-message"><div class="proto-answer">${esc(message.answer)}</div>${sourcesHtml(message, esc)}<p class="proto-small">AI ตอบ · ผู้เชี่ยวชาญยังไม่ตรวจ</p>${message.imageCount && message.basis !== "none" ? `<p class="proto-small">ดูจากรูปเป็นการประเมินเบื้องต้น</p>` : ""}${rateHtml(message, esc)}</div>`;
  }

  function photosHtml(state, message, { esc, icon }) {
    if (!message.imageCount) return "";
    const view = (url, index) => `<button class="proto-chat-photo" type="button" data-ask-photo-view="${esc(url)}" aria-label="ดูรูปที่ ${index + 1}"><img src="${esc(url)}" alt=""></button>`;
    if (state.photosOf === message.id && state.photos.length) return `<span class="proto-chat-photos">${state.photos.map(({ url }, index) => view(url, index)).join("")}</span>`;
    const kept = message.photos || [];
    const note = kept.length < message.imageCount ? `<span class="proto-photo-note">${icon("images")} ส่งรูป ${Number(message.imageCount)} รูป</span>` : "";
    const items = kept.map((id, index) => {
      const picture = state.pictures[id];
      if (picture === "failed") return `<button class="proto-chat-photo" type="button" data-ask-photo-retry="${esc(id)}" aria-label="โหลดรูปที่ ${index + 1} ใหม่">โหลดใหม่</button>`;
      return picture ? view(picture, index) : `<span class="proto-chat-photo" data-ask-photo-wait="${esc(id)}" role="img" aria-label="กำลังโหลดรูปที่ ${index + 1}">${icon("images")}</span>`;
    }).join("");
    return `${note}${items ? `<span class="proto-chat-photos">${items}</span>` : ""}`;
  }

  function chatHtml(state, { esc, icon, now, suggestions = [] }) {
    if (state.status === "closed") return `<p class="proto-empty">ยังไม่เปิดให้ใช้</p>`;
    if (state.status === "failed") return `<div class="proto-empty"><p>โหลดบทสนทนาไม่สำเร็จ</p><button class="proto-button proto-button-neutral" type="button" data-proto-action="ask-reload">ลองใหม่</button></div>`;
    if (state.status !== "ready") return `<p class="proto-empty">กำลังโหลด…</p>`;
    if (!state.messages.length) return `<p class="proto-empty">พิมพ์คำถาม หรือแนบรูปใบ ต้น หรือแมลงที่พบ</p>${suggestions.length ? `<div class="proto-suggestions" role="group" aria-label="คำถามแนะนำ">${suggestions.map((text) => `<button class="proto-button proto-button-neutral" type="button" data-ask-suggest="${esc(text)}">${esc(text)}</button>`).join("")}</div>` : ""}`;
    return state.messages.map((message) => `<div class="proto-message proto-is-user">${photosHtml(state, message, { esc, icon })}${esc(message.question)}</div>${replyHtml(message, { esc, now })}`).join("");
  }

  function attachmentsHtml(state, { esc, icon }) {
    if (!state.photos.length) return "";
    const pictures = state.photos.map(({ url }, index) => `<span class="proto-attachment"><img src="${esc(url)}" alt="รูปที่แนบ ${index + 1}">${state.reused ? "" : `<button type="button" data-ask-remove-photo="${index}" aria-label="เอารูปที่ ${index + 1} ออก">${icon("close")}</button>`}</span>`).join("");
    return `${pictures}${state.reused ? `<button class="proto-button proto-button-neutral proto-pill-button" type="button" data-proto-action="ask-drop-photos" aria-label="เลิกใช้รูปเดิม">ใช้รูปเดิม ${icon("close")}</button>` : ""}`;
  }

  return { SUGGESTIONS, suggestionsFor, createAsk, chatHtml, attachmentsHtml };
});
