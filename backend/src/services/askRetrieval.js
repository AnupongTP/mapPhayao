// Offline search over the agencies' articles. A line-by-line port of the
// FarmerAI search.py: same words, same order, same scores. It finds candidates;
// it does not decide whether an article answers the question.
const STOP = ["ช่วย", "หน่อย", "ครับ", "ค่ะ", "คะ", "เกิดจากอะไร", "เกิดจาก", "เพราะอะไร", "อย่างไร", "ยังไง", "ต้องทำอะไร",
  "ควรทำอะไร", "ควรทำ", "ทำอย่างไร", "อาการ", "อยากทราบ", "ต้องการทราบ", "ขอข้อมูล", "เกี่ยวกับ", "เรื่อง", "คำแนะนำ", "เบื้องต้น"];
const TOPICS = ["โรคขอบใบแห้ง", "โรคใบขีดโปร่งแสง", "โรคใบจุดสีน้ำตาล", "โรคไหม้", "โรคใบสีส้ม", "โรคเหลืองเตี้ย",
  "เพลี้ยกระโดดสีน้ำตาล", "เพลี้ยกระโดดหลังขาว", "เพลี้ยไฟ", "หญ้าข้าวนก", "ข้าววัชพืช", "เครื่องปักดำ", "เครื่องจักร",
  "ค่าวิเคราะห์ดิน", "วิเคราะห์ดิน", "แผนที่ศักยภาพ", "แผนที่", "ใบเหลือง", "ใบซีด", "ใบม้วน", "หนอนกอ", "หนอน", "โคนเน่า",
  "เชื้อรา", "น้ำขัง", "ขาดน้ำ", "ปุ๋ย", "ระยะปลูก", "หลังนา", "โคนต้นเน่า"].sort((a, b) => b.length - a.length);
const REGIONS = ["ภาคเหนือ", "ภาคกลาง", "ภาคใต้", "ภาคตะวันออกเฉียงเหนือ", "ภาคตะวันออก", "ภาคตะวันตก"];
const MAX_QUERY = 500;

// Python's \b sees Unicode letters; JavaScript's does not.
const word = (names) => `(?<![\\p{L}\\p{N}_])(?:${names})(?![\\p{L}\\p{N}_])`;
const MAIZE = `ข้าวโพด|${word("maize|corn")}`;
const RICE = `ข้าว|${word("rice")}`;
const hasMaize = (text) => new RegExp(MAIZE, "u").test(text);
const hasRice = (text) => new RegExp(RICE, "u").test(text);
const PROVINCE = /^จังหวัด[^|]{1,80}$/u;

function normalize(text) {
  return text.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}

function cropOf(query) {
  // "ข้าวโพด" contains "ข้าว", so maize is taken out before rice is tested.
  const text = normalize(query).replaceAll("กรมการข้าว", "");
  const maize = hasMaize(text);
  const rice = hasRice(text.replace(new RegExp(MAIZE, "gu"), ""));
  if (rice && maize) return "mixed";
  if (maize) return "maize";
  return rice ? "rice" : "unspecified";
}

function topicAnchors(query) {
  const text = normalize(query).replaceAll("หลังเก็บเกี่ยวข้าว", "หลังนา").replaceAll("หลังข้าว", "หลังนา");
  const hits = [];
  for (const topic of TOPICS) {
    if (text.includes(topic) && !hits.some((prior) => prior.includes(topic))) hits.push(topic);
  }
  return hits;
}

function topicMatches(topic, text) {
  // Do not match the unrelated word ถั่วเหลือง on its own.
  if (topic === "ใบเหลือง") return /ใบ[^\n]{0,24}เหลือง|เหลือง[^\n]{0,24}ใบ/u.test(text);
  if (topic === "ใบซีด") return /ใบ[^\n]{0,24}ซีด|ซีด[^\n]{0,24}ใบ/u.test(text);
  return text.includes(topic);
}

function terms(query) {
  const anchors = topicAnchors(query);
  if (anchors.length) return anchors;
  let text = normalize(query);
  for (const stop of STOP) text = text.replaceAll(stop, " ");
  text = text.replace(new RegExp(`ข้าวโพด|ข้าว|${word("rice|maize|corn")}`, "gu"), " ").replace(/[^\p{L}\p{N}_\u0e00-\u0e7f]+/gu, " ");
  return text.split(" ").filter((term) => [...term].length >= 2);
}

function addGrams(text, counts = new Map()) {
  const letters = [...text];
  for (let i = 0; i < letters.length - 2; i += 1) {
    const gram = letters[i] + letters[i + 1] + letters[i + 2];
    counts.set(gram, (counts.get(gram) || 0) + 1);
  }
  return counts;
}

// Whole tables stay whole, together with the text that gives their conditions.
function passages(article) {
  const lines = article.text.split(/\r\n|\r|\n/);
  if (lines[lines.length - 1] === "") lines.pop();
  const segments = [];
  let start = 0;
  let size = 0;
  let inTable = false;
  lines.forEach((line, i) => {
    const length = [...line].length;
    if (line.startsWith("[ตารางต้นฉบับ ")) {
      if (start < i) segments.push([start, i, false]);
      start = i; size = 0; inTable = true;
    }
    if (!inTable && size + length > 1600 && start < i) {
      segments.push([start, i, false]);
      start = i; size = 0;
    }
    size += length + 1;
    if (inTable && line.startsWith("[คง merged cells ")) {
      segments.push([start, i + 1, true]);
      start = i + 1; size = 0; inTable = false;
    }
  });
  if (start < lines.length) segments.push([start, lines.length, inTable]);
  const tables = segments.filter((segment) => segment[2]);
  const preamble = tables.length ? lines.slice(0, tables[0][0]).join("\n") : "";
  return segments.map(([lo, hi, isTable], i) => {
    const chunk = { id: `${article.id}#${String(i).padStart(4, "0")}`, article_id: article.id, title: article.title,
      source_url: article.source_url, agency: article.agency, text: lines.slice(lo, hi).join("\n"), contains_table: isTable };
    if (isTable) {
      const previousEnd = Math.max(0, ...tables.filter(([, end]) => end <= lo).map(([, end]) => end));
      const nextBegin = Math.min(lines.length, ...tables.filter(([begin]) => begin >= hi).map(([begin]) => begin));
      const headings = lines.slice(0, lo).map((line) => line.trim()).filter((line) => PROVINCE.test(line));
      let after = lines.slice(hi, nextBegin);
      // A following province starts a new scope; never attach it as a footnote.
      const nextProvince = after.findIndex((line) => PROVINCE.test(line.trim()));
      if (nextProvince >= 0) after = after.slice(0, nextProvince);
      chunk.context = { preamble: previousEnd ? preamble : "", section: headings.at(-1) || null,
        before: lines.slice(previousEnd, lo).join("\n"), after: after.join("\n") };
    }
    return chunk;
  });
}

function createRetriever(articles) {
  const documentFrequency = new Map();
  let total = 0;
  const chunks = articles.flatMap(passages).map((chunk) => {
    const title = normalize(chunk.title);
    const body = normalize(chunk.text);
    const text = normalize(`${chunk.title} ${chunk.text}`);
    const counts = addGrams(text);
    let length = 0;
    for (const [gram, count] of counts) {
      length += count;
      documentFrequency.set(gram, (documentFrequency.get(gram) || 0) + 1);
    }
    total += length;
    return { chunk, title, body, text, counts, length, titleCrop: cropOf(chunk.title) };
  });
  const average = Math.max(total / Math.max(1, chunks.length), 1);

  function search(query, limit = 3) {
    const crop = cropOf(query);
    const parts = terms(query);
    const anchors = topicAnchors(query);
    const normalized = normalize(query);
    const named = REGIONS.filter((region) => normalized.includes(region));
    const regions = named.filter((region) => !named.some((longer) => longer !== region && longer.includes(region)));
    const wanted = parts.reduce((counts, part) => addGrams(part, counts), new Map());
    if (!wanted.size) return { status: "needs_clarification", crop, results: [] };
    const ranked = [];
    for (const entry of chunks) {
      if (regions.length && !regions.some((region) => entry.text.includes(region))) continue;
      if ((crop === "maize" && entry.titleCrop === "rice") || (crop === "rice" && entry.titleCrop === "maize")) continue;
      if (anchors.length && !anchors.some((topic) => topicMatches(topic, entry.body) || topicMatches(topic, entry.title))) continue;
      if (crop === "maize" && !hasMaize(entry.body)) continue;
      if (crop === "rice" && !hasRice(entry.text)) continue;
      const matching = [...wanted.keys()].filter((gram) => entry.counts.has(gram));
      const coverage = matching.length / wanted.size;
      if (!matching.length || coverage < 0.25) continue;
      let score = 0;
      for (const gram of matching) {
        const count = entry.counts.get(gram);
        const df = documentFrequency.get(gram);
        const idf = Math.log(1 + (chunks.length - df + 0.5) / (df + 0.5));
        score += idf * (count * 2.2) / (count + 1.2 * (0.25 + 0.75 * entry.length / average));
      }
      score = score * coverage + parts.filter((part) => entry.title.includes(part)).length * 2;
      ranked.push({ score, chunk: entry.chunk });
    }
    ranked.sort((a, b) => b.score - a.score || (a.chunk.id < b.chunk.id ? -1 : 1));
    const results = ranked.slice(0, limit).map(({ score, chunk }) => ({ ...chunk, score }));
    return { status: results.length ? "candidates" : "no_candidates", crop, results };
  }

  return { search };
}

const CROP_WORDS = { rice: "ข้าว", maize: "ข้าวโพด" };

function buildSearchQuery({ question, previousQuestion = "", photoTerms = "", cropType = null }) {
  const crop = cropOf(question) === "unspecified" && cropType ? CROP_WORDS[cropType] || cropType : "";
  return [...[crop, question, photoTerms, previousQuestion].filter(Boolean).join(" ")].slice(0, MAX_QUERY).join("");
}

module.exports = { createRetriever, cropOf, buildSearchQuery };
