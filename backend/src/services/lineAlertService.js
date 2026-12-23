// Sends the plan tab's warnings to LINE, at most once a day per person. Off unless LINE_ALERTS_MODE says otherwise.
// The rules are the plan tab's own files, so LINE and the app never disagree.
const { setTimeout: wait } = require("node:timers/promises");

const TICK_MS = 15 * 60_000;
const FROM_HOUR = 7;
const TO_HOUR = 18;
const RAIN_REPEAT_DAYS = 14;
const MAX_SHOWN = 5;
const MAX_CACHE = 100;
// LINE clearly did not take the message.
const REFUSED = new Set(["LINE_BAD_REQUEST", "LINE_UNAUTHORIZED", "LINE_FORBIDDEN", "LINE_RATE_LIMITED", "CONFIGURATION_ERROR", "INVALID_RECIPIENT", "INVALID_MESSAGE"]);
// Nobody else will get through today either.
const STOPS = new Set(["LINE_UNAUTHORIZED", "LINE_FORBIDDEN", "LINE_RATE_LIMITED", "CONFIGURATION_ERROR"]);

const setting = (env, name) => String(env[name] ?? "").trim();

function lineAlertsOpen(env) {
  return ["on", "testers"].includes(env.LINE_ALERTS_MODE) && ["LINE_CHANNEL_ACCESS_TOKEN", "PUBLIC_APP_URL"].every((name) => setting(env, name));
}

function lineAlertAccess(env, userId) {
  if (!lineAlertsOpen(env)) return false;
  return env.LINE_ALERTS_MODE === "on" || setting(env, "LINE_ALERT_TESTER_USER_IDS").split(",").some((id) => id.trim() === userId);
}

function loadRules() {
  return { data: require("../../../frontend/js/prototype-data.js"), logic: require("../../../frontend/js/prototype-logic.js"),
    bridge: require("../../../frontend/js/prototype-bridge.js"), cycles: require("../../../frontend/js/prototype-store.js") };
}

function createWeather() {
  const kept = new Map();
  const storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => {
    kept.delete(key);
    kept.set(key, value);
    if (kept.size > MAX_CACHE) kept.delete(kept.keys().next().value);
  } };
  return require("../../../frontend/js/prototype-live.js").createLive({ fetchImpl: (...args) => fetch(...args), storage, timeoutMs: 20_000, maxInFlight: 2 });
}

const cut = (value, length) => { const letters = [...String(value)]; return letters.length > length ? `${letters.slice(0, length - 1).join("")}…` : letters.join(""); };

function buildMessage(shown, hidden, appUrl) {
  const line = (text, more = {}) => ({ type: "text", text, wrap: true, size: "sm", color: "#374151", ...more });
  const blocks = shown.map(({ parcelName, alert }, index) => ({ type: "box", layout: "vertical", spacing: "xs", ...(index ? { margin: "lg" } : {}), contents: [
    line(cut(alert.title, 80), { weight: "bold", size: "md", color: "#111827" }), line(`แปลง: ${cut(parcelName, 60)}`),
    line(cut(`${alert.period} · ${alert.reason}`, 200)), line(`ควรทำ: ${cut(alert.action, 100)}`)] }));
  return { type: "flex", altText: cut(`FarmTech: ${shown[0].alert.title} · ${shown[0].parcelName}`, 200),
    contents: { type: "bubble", body: { type: "box", layout: "vertical", contents: [...blocks,
      ...(hidden ? [line(`และอีก ${hidden} เรื่อง ดูในแอป`, { margin: "lg" })] : []),
      line("คำแนะนำเบื้องต้น ผู้เชี่ยวชาญยังไม่ได้ตรวจ", { margin: "lg", size: "xs", color: "#64748b" }),
      line("ปิดได้ที่ เมนู › ตั้งค่าการแจ้งเตือน", { size: "xs", color: "#64748b" })] },
    footer: { type: "box", layout: "vertical", contents: [{ type: "button", style: "primary", color: "#0f766e", action: { type: "uri", label: "เปิดแอป", uri: appUrl } }] } } };
}

function createLineAlerts({ store, loadPlanning, listParcels, pushMessage, live = null, env = process.env, now = Date.now, logger = console }) {
  let rules = null;
  let doneDay = null;
  let busy = false;
  let stopped = false;
  let timer = null;

  // Same steps as the plan tab: the season follows the parcel, then the shared rules decide.
  async function alertsFor(userId, day) {
    const { logic, data, bridge, cycles } = rules;
    const { cycles: rows, settings } = await loadPlanning(userId);
    if (settings.sendTo !== "line") return [];
    const parcels = new Map((await listParcels(userId)).map((parcel) => [parcel.id, bridge.toTabParcel(parcel, data.varieties)]));
    const found = [];
    for (const row of rows) {
      const parcel = parcels.get(row.parcelId);
      if (!parcel || !["planned", "planted"].includes(row.status)) continue;
      const view = bridge.cropView(parcel, bridge.followParcel(parcel, cycles.toTabCycle(row), { logic, data, today: day }), data);
      if (!view.varietyId || !parcel.point) continue;
      // About 1 km, like the plan tab: never the exact place.
      const point = parcel.point.map((value) => Math.round(value * 100) / 100);
      const [forecast, history] = [await live.getForecast(...point), await live.getRainHistory(...point)];
      const known = { forecast: forecast.status === "demo" ? null : forecast, history: history.status === "demo" ? null : history };
      for (const alert of logic.evaluateAlerts({ ...parcel, ...view }, { ...view.cycle, water: view.water }, day, false, data, known)) {
        // Nothing based on sample weather, nothing switched off, nothing already read in the app.
        if (alert.sample || alert.source.includes("ตัวอย่าง") || settings.alerts?.[alert.id] === false) continue;
        if (alert.id === "A1" && floweringIsOver(view, day)) continue;
        const readAt = row.alerts?.[alert.id]?.readAt;
        found.push({ key: `${row.id}:${alert.id}`, parcelName: parcel.name, alert, readAt });
      }
    }
    return found;
  }

  // The plan tab keeps this warning on screen; a message that arrives today must be about what is ahead.
  function floweringIsOver({ cycle, varietyId }, day) {
    const { logic, data } = rules;
    const start = cycle.status === "planted" ? cycle.plantedDate : cycle.plan?.[cycle.plan.selected || "A"];
    return Boolean(start) && logic.asDate(day) > logic.asDate(logic.computeStages(varietyId, start, data).flowerEnd);
  }

  async function sendTo(user, day) {
    const { logic } = rules;
    const rainAgain = logic.dateIso(logic.addDays(day, -RAIN_REPEAT_DAYS));
    const told = await store.previousItems(user.id);
    const stillFresh = ({ alert }, date) => alert.id !== "A2" || date > rainAgain;
    const due = (await alertsFor(user.id, day)).filter((item) => !(item.readAt && stillFresh(item, item.readAt))
      && !told.some((past) => past.key === item.key && stillFresh(item, past.day)));
    if (!due.length || stopped) return "none";
    const shown = due.slice(0, MAX_SHOWN);
    const total = Number.parseInt(setting(env, "LINE_ALERTS_DAILY_TOTAL"), 10);
    if (!await store.claim(user.id, day, shown.map(({ key }) => key), Number.isInteger(total) && total >= 0 ? total : 100)) return "none";
    let status = "sent";
    let code = null;
    try {
      await pushMessage(user.lineUserId, buildMessage(shown, due.length - shown.length, setting(env, "PUBLIC_APP_URL")));
    } catch (error) {
      code = error?.code || "unknown";
      status = REFUSED.has(code) ? "failed" : "unknown";
    }
    await store.finish(user.id, day, status);
    if (code) logger.warn("line-alert-not-sent", { status, code });
    return STOPS.has(code) ? "stop" : status;
  }

  async function run() {
    if (busy || !lineAlertsOpen(env)) return 0;
    const local = new Date(now() + 7 * 3_600_000);
    const day = local.toISOString().slice(0, 10);
    if (local.getUTCHours() < FROM_HOUR || local.getUTCHours() >= TO_HOUR || doneDay === day) return 0;
    busy = true;
    let sent = 0;
    try {
      rules ||= loadRules();
      live ||= createWeather();
      for (const user of (await store.recipients(day)).filter(({ id }) => lineAlertAccess(env, id))) {
        if (stopped) return sent;
        let result = "none";
        try { result = await sendTo(user, day); } catch (error) { logger.error("line-alert-user-failed", { code: error?.code || "unknown" }); }
        if (result === "sent") sent += 1;
        if (result === "stop") break;
        await wait(0);
      }
      doneDay = day;
      logger.info("line-alerts", { day, sent });
    } catch (error) {
      logger.error("line-alerts-failed", { code: error?.code || "unknown" });
    } finally {
      busy = false;
    }
    return sent;
  }

  function start() {
    if (timer || !lineAlertsOpen(env)) return;
    const tick = () => { void run(); };
    timer = setInterval(tick, TICK_MS);
    timer.unref?.();
    setImmediate(tick);
  }

  function stop() {
    stopped = true;
    if (timer) clearInterval(timer);
    timer = null;
  }

  return { run, start, stop };
}

module.exports = { createLineAlerts, lineAlertAccess };
