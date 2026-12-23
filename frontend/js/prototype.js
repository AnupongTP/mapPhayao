(function () {
  "use strict";

  const DATA = window.ProtoData;
  const LOGIC = window.ProtoLogic;
  const PARCELS = window.ProtoParcels;
  const app = document.getElementById("proto-app");
  const overlay = document.getElementById("proto-overlay");
  const toastNode = document.getElementById("proto-toast");
  const titles = { map: "FarmTech", plan: "แผนปลูก", price: "ราคา", ask: "ถาม" };
  const tabNames = { map: "แผนที่", plan: "แผนปลูก", price: "ราคา", ask: "ถาม" };
  const outputUnits = { tons: "ตัน", revenue: "บาท", cashCost: "บาท", totalCost: "บาท", cashProfit: "บาท", netPerRai: "บาท/ไร่", breakEven: "บาท/ตัน" };
  const months = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  const waterNames = { rain: "น้ำฝน", irrigation: "ระบบชลประทาน", surface: "แม่น้ำ / ลำห้วย / คลองธรรมชาติ", pond: "สระ / บ่อกักเก็บน้ำ", groundwater: "น้ำบาดาล" };
  const costNames = { seed: "เมล็ดพันธุ์", fertilizer: "ปุ๋ย", hiredLabor: "แรงงานจ้าง", householdLabor: "แรงงานครัวเรือน", machinery: "เครื่องจักร", water: "น้ำ", transport: "ขนส่ง", other: "อื่น ๆ" };
  const customGlyphs = {
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3.4" fill="#fff"/><rect x="6.6" y="2.4" width="2.8" height="5.2" rx="1.4" fill="#fff"/><rect x="14.6" y="2.4" width="2.8" height="5.2" rx="1.4" fill="#fff"/><path d="M3.8 10h16.4" fill="none" stroke="#000" stroke-width="1.8" stroke-linecap="round"/><circle cx="8" cy="14" r="1.4" fill="#000"/><circle cx="12" cy="14" r="1.4" fill="#000"/><circle cx="16" cy="14" r="1.4" fill="#000"/><circle cx="8" cy="17.6" r="1.4" fill="#000"/><circle cx="12" cy="17.6" r="1.4" fill="#000"/>',
    ask: '<path d="M4 7.5A3.5 3.5 0 017.5 4h9A3.5 3.5 0 0120 7.5v5a3.5 3.5 0 01-3.5 3.5H11l-5 4v-4.3A3.5 3.5 0 014 12.5z" fill="#fff"/><path d="M12 5.8l1.2 2.6 2.6 1.2-2.6 1.2L12 13.4l-1.2-2.6-2.6-1.2 2.6-1.2z" fill="#000"/>',
    drop: '<path d="M12 2.8S5.5 10 5.5 14.2a6.5 6.5 0 0013 0C18.5 10 12 2.8 12 2.8z" fill="#fff"/><path d="M9 14.6a3 3 0 002.6 2.9" fill="none" stroke="#000" stroke-width="1.8" stroke-linecap="round"/>',
    warn: '<path d="M12 3.2L21.5 19.6a1.6 1.6 0 01-1.4 2.4H3.9a1.6 1.6 0 01-1.4-2.4z" fill="#fff" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/><path d="M12 9.4v5.2" fill="none" stroke="#000" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="18" r="1.5" fill="#000"/>',
    send: '<path d="M3.5 11.2L20.5 3.5l-6.3 17-3.2-7z" fill="#fff" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/><path d="M11 13.5l4.8-5" fill="none" stroke="#000" stroke-width="1.8" stroke-linecap="round"/>',
    account: '<circle cx="12" cy="8" r="3.4" fill="none" stroke="#fff" stroke-width="2"/><path d="M4.5 20a7.5 7.5 0 0115 0" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>',
    survey: '<path d="M7 4.5h10a2 2 0 012 2v13H5v-13a2 2 0 012-2z" fill="none" stroke="#fff" stroke-width="2"/><path d="M9 9h6M9 13h6M9 17h3" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>',
    settings: '<path d="M12 3.5l1.3 1.2 1.8-.1.8 1.6 1.6.8-.1 1.8 1.2 1.3-.8 1.6.8 1.6-1.2 1.3.1 1.8-1.6.8-.8 1.6-1.8-.1L12 20.5l-1.3-1.2-1.8.1-.8-1.6-1.6-.8.1-1.8-1.2-1.3.8-1.6-.8-1.6 1.2-1.3-.1-1.8 1.6-.8.8-1.6 1.8.1z" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="none" stroke="#fff" stroke-width="1.8"/>',
    harvest: '<path d="M12 20V9M12 14c-5 0-7-3-7-7 4 0 7 2 7 7zM12 12c0-4 2-6 7-6 0 4-2 6-7 6z" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
    fertilizer: '<path d="M12 3v18M6 7c3 0 6 2 6 5-4 0-6-2-6-5zM18 7c-3 0-6 2-6 5 4 0 6-2 6-5zM6 14c3 0 6 2 6 5-4 0-6-2-6-5zM18 14c-3 0-6 2-6 5 4 0 6-2 6-5z" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    spray: '<path d="M8 7h8l1 13H7L8 7zM9 4h6v3H9zM15 5h4M19 5l2 2M12 3V2" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    weed: '<path d="M12 21V10M12 14c-4 0-6-2-6-6 4 0 6 2 6 6zM12 12c0-4 2-6 6-6 0 4-2 6-6 6zM8 21h8" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
  };
  let iconCounter = 0;

  if (!LOGIC.isPrototypeHost(window.location.hostname)) return;

  const STORE = window.ProtoStore;
  const BRIDGE = window.ProtoBridge;
  const UI_KEY = "farmtech.tabs.ui.v1";
  const ASK_NOTICE_KEY = "farmtech.ask.notice.v1";
  const ASK = window.ProtoAsk.createAsk({
    apiBaseUrl: () => window.AppConfig.apiBaseUrl,
    getToken: () => window.MapLiffMode.getCurrentIdToken(),
    fetch: (...args) => window.fetch(...args),
    prepareFile: (file) => window.MapParcelPhotoProcessing.prepareFile(file),
    onChange: () => refreshAsk(),
    newId: () => window.crypto.randomUUID(),
    objectUrls: window.URL,
  });
  const SAVE_FAILED = "บันทึกไม่สำเร็จ ลองอีกครั้ง";
  const SAVE_CONFLICT = "มีการแก้จากอีกเครื่องไปแล้ว นี่คือข้อมูลล่าสุด";
  const SIM_BLOCKED = "ออกจากวันที่จำลองก่อนบันทึก";
  const DEFAULT_SETTINGS = { alerts: { A1: true, A2: true, A3: true, A4: true, forecast: true }, quietHours: true, sendTo: "app" };
  // The browser keeps display choices only. Plans and field work live in the database.
  const state = { selectedParcelId: null, simulatedDate: null, degraded: false, ...readUi() };
  let session = BRIDGE.getState();
  let settled = false;
  let tabChosen = false;
  let saveBusy = false;
  let activeSheet = null;
  let toastTimer = null;
  let marketMode = "price";
  let marketParcelId = null;
  let marketCommodity = null;
  let marketSelectedIndex = 11;
  let askGeneral = false;
  let askDraft = "";
  let askShownKey = null;
  const askDrawn = new WeakMap();
  let askShownMessages = null;
  // Old photos are fetched only when they come into view.
  const askPhotoWatcher = new IntersectionObserver((entries) => entries.filter((entry) => entry.isIntersecting)
    .forEach(({ target }) => { askPhotoWatcher.unobserve(target); void ASK.loadPhoto(target.dataset.askPhotoWait); }), { rootMargin: "200px" });
  let route = { tab: "map" };
  let lastRenderKey = "";
  let planController = null;
  let tabBarForcedHidden = false;
  let surveyIndex = 0;
  let surveySummaryOpen = false;
  let surveyAnswers = {};
  let accountProfile = null;
  const profitDrafts = new Map();
  const profitStatus = new Map();
  let profitTimer = null;
  let profitTimerParcel = null;
  const coveredByPane = new Set();

  function readUi() {
    try {
      const saved = JSON.parse(window.localStorage.getItem(UI_KEY)) || {};
      return {
        selectedParcelId: typeof saved.selectedParcelId === "string" ? saved.selectedParcelId : null,
        simulatedDate: /^\d{4}-\d{2}-\d{2}$/.test(saved.simulatedDate || "") ? saved.simulatedDate : null,
      };
    } catch { return {}; }
  }

  function saveUi() {
    try { window.localStorage.setItem(UI_KEY, JSON.stringify({ selectedParcelId: state.selectedParcelId, simulatedDate: state.simulatedDate })); }
    catch { /* private mode may block storage; the choices then last for this visit */ }
  }

  const esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const today = () => {
    const date = LOGIC.asDate(state.simulatedDate || new Date());
    date.setHours(9, 0, 0, 0);
    return date;
  };
  const realTodayIso = () => LOGIC.dateIso(new Date());
  const defaultPlan = () => {
    const starts = LOGIC.defaultPlanStarts(today());
    return { A: LOGIC.dateIso(starts.A), B: LOGIC.dateIso(starts.B) };
  };
  const allParcels = () => session.parcels;
  const currentParcel = () => allParcels().find((parcel) => parcel.id === state.selectedParcelId) || allParcels()[0] || null;
  const cropName = (crop) => crop === "rice" ? "ข้าว" : "ข้าวโพด";
  const settings = () => {
    const saved = STORE.getExtras().settings;
    return { ...DEFAULT_SETTINGS, ...saved, alerts: { ...DEFAULT_SETTINGS.alerts, ...(saved.alerts || {}) } };
  };

  const harvestDateFor = (varietyId, plantedDate) => BRIDGE.harvestDateFor(varietyId, plantedDate, { logic: LOGIC, data: DATA });
  const followParcel = (parcel, cycle) => BRIDGE.followParcel(parcel, cycle, { logic: LOGIC, data: DATA, today: realTodayIso() });

  // What a parcel looks like before anything about it has been saved.
  function startingCycle(parcel) {
    const cycle = {
      id: null, version: 0, status: "planning", crop: parcel.crop, varietyName: parcel.varietyName, calcVariety: parcel.varietyId,
      method: parcel.method, plan: null, plantedDate: null, plantedDateSource: null, harvestDate: null, estimate: null,
      harvest: null, water: null, alerts: {}, activities: [],
    };
    if (!parcel.crop || !parcel.plantingDate || parcel.plantingDate <= realTodayIso()) return cycle;
    return { ...cycle, status: "planned", plan: { crop: parcel.crop, variety: parcel.varietyId, method: parcel.method, A: parcel.plantingDate, B: null, selected: "A" } };
  }

  function viewFor(parcel) {
    if (!parcel) return null;
    const saved = STORE.cycleFor(parcel.id);
    const cycle = saved ? followParcel(parcel, saved) : startingCycle(parcel);
    const { crop, varietyId, water } = BRIDGE.cropView(parcel, cycle, DATA);
    return {
      source: parcel, saved: Boolean(saved), crop, varietyId, water,
      supported: Boolean(crop),
      unanswered: !saved && Boolean(parcel.crop && parcel.plantingDate) && parcel.plantingDate <= realTodayIso(),
      parcel: { ...parcel, crop, varietyId, water, commodityId: crop === "maize" ? "maize_feed" : DATA.varieties[varietyId]?.commodity || "rice_jasmine" },
      cycle: { ...cycle, crop, water, history: STORE.historyFor(parcel.id) },
      varietyLabel: varietyLabel(parcel, crop, varietyId),
    };
  }

  // The farmer's own variety name comes first; the variety used for dates is named only when it differs.
  function varietyLabel(parcel, crop, varietyId) {
    const calculated = DATA.varieties[varietyId]?.name || "";
    if (crop !== parcel.crop || !parcel.varietyName || parcel.varietyId) return calculated || parcel.varietyName || "ไม่ระบุพันธุ์";
    return calculated ? `${parcel.varietyName} (เทียบกับ ${calculated})` : parcel.varietyName;
  }

  const currentView = () => viewFor(currentParcel());
  const viewById = (id) => viewFor(allParcels().find((parcel) => parcel.id === id));
  const thaiDate = (value, options = {}) => {
    const formatted = LOGIC.thaiShortDate(value);
    if (formatted === "—" || Object.keys(options).length === 0) return formatted;
    return LOGIC.asDate(value).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric", ...options });
  };
  const thaiTime = (value) => {
    const date = LOGIC.asDate(value);
    if (!date || Number.isNaN(date.getTime())) return "—";
    return date.toLocaleString("th-TH", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  };
  const thaiNumber = (value, decimals = 0) => Number(value || 0).toLocaleString("th-TH", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const cycleStart = (cycle) => cycle.plantedDate || cycle.plan?.[cycle.plan.selected || "A"] || null;
  const contextLine = (view) => [view.supported && !view.unanswered ? LOGIC.seasonLabel(view.crop, cycleStart(view.cycle) || defaultPlan().A) : "", view.supported ? PARCELS.varietyText(view.varietyLabel) : view.source.cropLabel, view.source.areaText].filter(Boolean).join(" · ");
  const statusText = (view) => !view.supported ? "ยังวางแผนไม่ได้" : view.unanswered ? "ยังไม่ได้ตอบ" : ({ planning: "ยังไม่ได้วางแผน", planned: "วางแผนปลูกแล้ว", planted: "กำลังปลูก", harvested: "เก็บเกี่ยวแล้ว" })[view.cycle.status];
  const LIVE = window.ProtoLive || null;
  const liveData = { forecast: {}, history: {}, prices: {}, markets: {} };
  const livePending = new Set();
  let liveRenderDeferred = false;
  const isReal = (result) => Boolean(result) && ["live", "cached", "snapshot"].includes(result.status);
  const commodityFor = (view) => view?.supported ? view.parcel.commodityId : "rice_jasmine";
  const liveParcelKey = (parcel) => parcel?.point ? PARCELS.liveKey(...parcel.point) : null;
  const liveForecast = (parcel) => liveData.forecast[liveParcelKey(parcel)] || null;
  const liveHistory = (parcel) => liveData.history[liveParcelKey(parcel)] || null;
  const livePrices = (commodity) => liveData.prices[commodity] || null;
  // สศก. publishes no glutinous paddy price in the data used here.
  const hasRealPrice = (commodity) => Boolean(LIVE?.PRODUCT_NAMES?.[commodity]);
  const liveMarkets = (commodity) => liveData.markets[commodity] || null;
  const sourceLink = (source) => `<a class="proto-source-link" href="${esc(source.url)}" target="_blank" rel="noopener">${esc(source.label)}</a>`;
  const visibleAlerts = (alerts) => alerts.filter((alert) => settings().alerts[alert.id] !== false);

  function needLive(kind, key, load) {
    const id = `${kind}:${key}`;
    const existing = liveData[kind][key];
    // Left open past midnight, the page must ask for a new forecast.
    const day = kind === "forecast" ? LOGIC.dateIso(new Date()) : "";
    if (existing && existing.degraded === Boolean(state.degraded) && existing.day === day) return;
    if (livePending.has(id)) return;
    livePending.add(id);
    const requestedDegraded = Boolean(state.degraded);
    load().then((result) => {
      livePending.delete(id);
      if (requestedDegraded !== Boolean(state.degraded)) return;
      liveData[kind][key] = { ...result, degraded: requestedDegraded, day };
      scheduleRender();
    }, () => { livePending.delete(id); });
  }

  function requestLive() {
    if (!LIVE || route.tab === "map") return;
    LIVE.setDegraded(Boolean(state.degraded));
    const parcel = currentParcel();
    const key = liveParcelKey(parcel);
    if (key) {
      // Outside weather services get the parcel's position to about 1 km, never the exact place.
      const [lat, lon] = parcel.point.map((value) => Math.round(value * 100) / 100);
      needLive("forecast", key, () => LIVE.getForecast(lat, lon));
      needLive("history", key, () => LIVE.getRainHistory(lat, lon));
    }
    // The parcel's own list is always needed: it sets the first price in the profit form.
    for (const commodity of new Set([marketCommodity, commodityFor(currentView())].filter(Boolean))) {
      needLive("prices", commodity, () => LIVE.getPrices(commodity));
      needLive("markets", commodity, () => LIVE.getMarketPrices(commodity));
    }
  }

  function scheduleRender() {
    const active = document.activeElement;
    const typing = active && app.contains(active) && /^(INPUT|SELECT|TEXTAREA)$/.test(active.tagName);
    if (typing || !overlay.hidden) { liveRenderDeferred = true; return; }
    liveRenderDeferred = false;
    render();
  }

  // Sits on each part that is not real, instead of one vague badge for the page.
  const sampleTag = `<span class="proto-demo-badge">ตัวอย่าง</span>`;

  function resetLive() {
    for (const kind of Object.keys(liveData)) liveData[kind] = {};
    livePending.clear();
  }

  function icon(name) {
    if (customGlyphs[name]) {
      const id = `proto-icon-mask-${name}-${++iconCounter}`;
      return `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">${customGlyphs[name]}</mask><rect width="24" height="24" fill="currentColor" mask="url(#${id})"/></svg>`;
    }
    return window.MapUiIcons?.create(name)?.outerHTML || "";
  }

  // --- Saving ---

  function saveBlockedReason() {
    if (state.simulatedDate) return SIM_BLOCKED;
    const status = STORE.getStatus();
    if (session.login !== "signed-in") return "เข้าสู่ระบบผ่าน LINE ก่อนบันทึก";
    if (status === "unavailable") return "ตอนนี้ดูได้อย่างเดียว ยังบันทึกไม่ได้";
    if (status !== "ready") return "ยังโหลดข้อมูลที่บันทึกไว้ไม่เสร็จ ลองอีกครั้ง";
    return "";
  }

  const saveCycle = (parcel, change) => STORE.saveCycle(parcel.id, (latest) => change(latest ? followParcel(parcel, latest) : startingCycle(parcel)));

  // Runs one save. The form stays open with its values until the server has accepted it.
  async function runSave(button, work, message, { busy = "กำลังบันทึก", failed = SAVE_FAILED } = {}) {
    if (saveBusy) return false;
    const blocked = saveBlockedReason();
    if (blocked) { showToast(blocked); return false; }
    saveBusy = true;
    const label = button?.innerHTML;
    if (button) { button.disabled = true; button.textContent = busy; }
    const restore = () => { if (button?.isConnected) { button.disabled = false; button.innerHTML = label; } };
    try {
      await work();
    } catch (error) {
      if (error.stale) return false;
      restore();
      if (error.conflict) { planController?.forget(); scheduleRender(); }
      showToast(error.conflict ? SAVE_CONFLICT : error.statusCode === 401 ? "เปิดหน้านี้ไว้นานเกินไป ปิดแล้วเปิดใหม่จาก LINE" : error.statusCode === 400 ? "บันทึกไม่ได้ ดูตัวเลขและข้อความอีกครั้ง" : failed);
      return false;
    } finally {
      saveBusy = false;
    }
    if (!overlay.hidden && overlay.contains(button)) closeOverlay();
    if (overlay.hidden) render(); else liveRenderDeferred = true;
    if (message) showToast(message);
    return true;
  }

  // For small notes such as "alert opened": never bothers the farmer when it fails.
  function saveQuietly(parcel, change) {
    if (saveBlockedReason()) return;
    saveCycle(parcel, change).then(scheduleRender, (error) => { if (!error.stale) scheduleRender(); });
  }

  function loadPlans() {
    const loading = STORE.load();
    scheduleRender();
    return loading.then(scheduleRender);
  }

  function clearUserData() {
    clearTimeout(profitTimer);
    profitTimer = null;
    STORE.reset();
    planController?.forget();
    profitDrafts.clear();
    profitStatus.clear();
    ASK.reset();
    askGeneral = false;
    askDraft = "";
    marketParcelId = null;
    marketCommodity = null;
    accountProfile = null;
    surveyAnswers = {};
    if (!overlay.hidden) closeOverlay();
  }

  function onSession(next) {
    const changed = next.userId !== session.userId;
    const leaving = changed && session.userId;
    if (changed) clearUserData();
    session = next;
    // scheduleRender waits while someone types; the previous person's page must not.
    if (leaving) render();
    if (session.userId && STORE.getStatus() === "idle") { void loadPlans(); return; }
    scheduleRender();
  }

  // --- Navigation ---

  function routeInfo(hash = window.location.hash) {
    const value = String(hash || "").replace(/^#/, "");
    if (value === "map" || !value) return { tab: "map" };
    if (["plan", "price", "ask"].includes(value)) return { tab: value };
    if (value.startsWith("plan/")) {
      let id = "";
      try { id = decodeURIComponent(value.slice(5)); } catch { /* a broken link opens the list */ }
      return { tab: "plan", parcelId: id };
    }
    return { tab: "map", invalid: true };
  }

  function writeHash(hash) {
    if (settled && window.location.hash !== hash) window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${hash}`);
  }

  function open(next) {
    flushProfit();
    if (!overlay.hidden) closeOverlay();
    if (next.tab !== "ask") { ASK.close(); askShownKey = null; }
    route = next;
    if (route.parcelId && route.parcelId !== state.selectedParcelId) marketCommodity = null;
    if (route.parcelId) { state.selectedParcelId = route.parcelId; marketParcelId = route.parcelId; }
    saveUi();
    writeHash(route.parcelId ? `#plan/${encodeURIComponent(route.parcelId)}` : `#${route.tab}`);
    render();
  }

  function go(hash) {
    const next = routeInfo(String(hash));
    open(next);
    if (next.invalid) showToast("ไม่พบหน้านี้");
  }

  function setTab(tab) {
    tabChosen = true;
    open({ tab: tabNames[tab] ? tab : "map" });
  }

  const MAP_BUSY_CLASSES = ["mobile-parcel-drawing", "desktop-parcel-drawing", "result-map-view"];
  const isTextField = (node) => Boolean(node?.matches?.('textarea, [contenteditable="true"], input:not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="range"]):not([type="button"]):not([type="submit"])'));

  // Shows or hides the tab bar and tells the map's own bottom controls how much room it takes.
  function updateTabBar() {
    const tabBar = app.querySelector(".proto-tabbar");
    if (!tabBar) return;
    const active = document.activeElement;
    const mapBusy = route.tab === "map" && (MAP_BUSY_CLASSES.some((name) => document.body.classList.contains(name))
      || (isTextField(active) && !app.contains(active) && !overlay.contains(active)));
    app.classList.toggle("proto-map-busy", mapBusy);
    tabBar.hidden = tabBarForcedHidden || mapBusy;
    const height = `${tabBar.hidden ? 0 : Math.ceil(tabBar.getBoundingClientRect().height)}px`;
    if (document.body.style.getPropertyValue("--proto-tabbar-h") !== height) document.body.style.setProperty("--proto-tabbar-h", height);
  }

  function setTabBarHidden(hidden) {
    tabBarForcedHidden = Boolean(hidden);
    updateTabBar();
  }

  // The map stays mounted. While another tab covers it, keyboard and screen readers skip it.
  function coverMap(covered) {
    if (!covered) { coveredByPane.forEach((node) => { node.inert = false; }); coveredByPane.clear(); return; }
    for (const node of document.body.children) {
      if ([app, overlay, toastNode].includes(node) || ["SCRIPT", "STYLE", "DIALOG"].includes(node.tagName) || node.inert) continue;
      if ((Number(getComputedStyle(node).zIndex) || 0) >= 1110) continue;
      node.inert = true;
      coveredByPane.add(node);
    }
  }

  const appContext = {
    state: () => state, render, today: () => today(), data: DATA, logic: LOGIC, parcels: PARCELS,
    icon, sampleTag, showToast, openOverlay, closeOverlay, go, openWaterSheet, allParcels, defaultPlan,
    view: viewById, runSave, saveCycle, saveQuietly, store: STORE, harvestDateFor, notices, gate, estimateFor,
    liveForecast: (id) => liveForecast(allParcels().find((item) => item.id === id)),
    liveHistory: (id) => liveHistory(allParcels().find((item) => item.id === id)),
    visibleAlerts, thaiDate: (value) => thaiDate(value), thaiNumber: (value, decimals = 0) => thaiNumber(value, decimals),
  };

  // The reason the farmer's parcels cannot be shown, or "" when they can.
  function gate() {
    const card = (title, text, button = "") => `<section class="proto-section"><div class="proto-empty-state"><h2>${title}</h2>${text ? `<p>${text}</p>` : ""}${button}</div></section>`;
    if (session.login === "connecting") return card("กำลังเชื่อมต่อ…", "รอสักครู่ กำลังโหลดแปลงของคุณ");
    if (session.login === "signed-out") return card("เข้าสู่ระบบผ่าน LINE เพื่อดูแปลงของคุณ", "เปิดหน้านี้จากเมนูใน LINE แล้วแปลงของคุณจะขึ้นที่นี่");
    if (allParcels().length) return "";
    if (session.stale) return card("โหลดรายการแปลงไม่สำเร็จ", "ตรวจอินเทอร์เน็ต แล้วเปิดหน้านี้อีกครั้ง");
    return card("ยังไม่มีแปลง", "วาดแปลงบนแผนที่ก่อน แล้วแปลงจะขึ้นที่นี่เอง", `<button class="proto-button proto-button-primary" data-proto-action="go-map">ไปวาดแปลงที่แผนที่</button>`);
  }

  function notices() {
    if (session.login !== "signed-in") return "";
    const status = STORE.getStatus();
    return [
      session.stale && allParcels().length ? `<div class="proto-banner" role="status">โหลดแปลงใหม่ไม่ได้ ที่เห็นอาจไม่ใช่ข้อมูลล่าสุด</div>` : "",
      status === "failed" ? `<div class="proto-banner proto-banner-action" role="status"><span>เปิดแผนปลูกที่บันทึกไว้ไม่ได้</span><button class="proto-button proto-button-neutral" data-proto-action="plans-reload">ลองอีกครั้ง</button></div>` : "",
      status === "unavailable" ? `<div class="proto-banner" role="status">ตอนนี้ดูได้อย่างเดียว ยังบันทึกแผนปลูกไม่ได้</div>` : "",
    ].join("");
  }

  function render() {
    if (route.parcelId && session.login === "signed-in" && !session.stale && !allParcels().some((parcel) => parcel.id === route.parcelId)) {
      route = { tab: "plan" };
      writeHash("#plan");
      showToast("ไม่พบแปลงนี้");
    }
    const activeTab = route.tab;
    const mapScreen = activeTab === "map";
    const view = currentView();
    // Keep the reader's place when the same screen is redrawn after a save or a choice.
    const renderKey = `${activeTab}|${route.parcelId || ""}|${activeTab === "price" ? marketMode : ""}`;
    const previousMain = app.querySelector("#proto-main");
    const keepScroll = previousMain && renderKey === lastRenderKey ? previousMain.scrollTop : 0;
    lastRenderKey = renderKey;
    planController?.destroy();
    const menuButton = `<button class="proto-icon-button proto-menu-button" data-proto-action="menu" aria-label="เมนู">${icon("ellipsis-vertical")}</button>`;
    const tabBar = `<nav class="proto-tabbar" role="tablist" aria-label="เมนูหลัก">${["map", "plan", "price", "ask"].map((tab) => `<button class="proto-tab" role="tab" data-proto-tab="${tab}" aria-current="${activeTab === tab ? "page" : "false"}" aria-selected="${activeTab === tab}"><span class="proto-tab-icon">${icon(({ map: "map", plan: "calendar", price: "chart", ask: "ask" })[tab])}</span><span>${tabNames[tab]}</span></button>`).join("")}</nav>`;
    app.classList.toggle("proto-on-map", mapScreen);
    if (mapScreen) {
      app.innerHTML = `${menuButton}${tabBar}`;
    } else {
      const dateLine = state.simulatedDate ? `<button class="proto-simbar" data-proto-action="real-date">วันที่จำลอง: ${esc(thaiDate(state.simulatedDate))} · ใช้วันที่จริง</button>` : "";
      const degraded = state.degraded ? `<div class="proto-banner">กำลังจำลองว่าดึงข้อมูลไม่ได้ จึงไม่เตือนเรื่องฝน</div>` : "";
      const context = activeTab === "price" && view ? `<button class="proto-context" data-proto-action="switch-parcel"><span class="proto-context-icon">${icon("parcels")}</span><span class="proto-context-main"><strong>${esc(view.source.name)}</strong><span>${esc(contextLine(view))}</span></span><span class="proto-context-chevron">${icon("chevron-down")}</span></button>` : "";
      app.innerHTML = `<header class="proto-header"><h1 class="proto-title">${esc(titles[activeTab])}</h1><div class="proto-header-actions">${menuButton}</div></header>${context}${dateLine}<main class="proto-main" id="proto-main">${degraded}${activeTab === "ask" ? "" : notices()}${renderTab(view)}</main>${tabBar}`;
    }
    if (activeTab === "plan") {
      planController = planController || window.ProtoPlan.create(appContext);
      const host = document.createElement("div"); host.id = "proto-plan-host"; host.className = "proto-plan-host";
      app.querySelector("#proto-main").append(host);
      if (route.parcelId) planController.renderParcel(host, route.parcelId); else planController.renderList(host);
    }
    if (activeTab === "price" && marketMode === "profit") refreshProfitOutputs();
    if (activeTab === "ask") {
      if (session.login === "signed-in") void ASK.open(askKey());
      refreshAsk();
    }
    if (keepScroll) { const main = app.querySelector("#proto-main"); if (main) main.scrollTop = keepScroll; }
    coverMap(!mapScreen);
    updateTabBar();
    requestLive();
  }

  function renderTab(view) {
    if (route.tab === "price") return renderMarket(view);
    if (route.tab === "ask") return renderAi(view);
    return "";
  }

  function renderFooter(note = "", options = {}) {
    const className = options.fresh ? `proto-fresh${options.stale ? " is-stale" : ""}` : "proto-footer";
    return `<p class="${className}">${note ? `<span>${esc(note)}</span>` : ""}<span>คำแนะนำเบื้องต้น ผู้เชี่ยวชาญยังไม่ได้ตรวจ</span></p>`;
  }

  function marketView() {
    return viewById(marketParcelId) || currentView();
  }

  function renderMarket(selectedView) {
    const view = marketMode === "profit" ? marketView() : selectedView;
    const cycle = view?.cycle;
    const commodityKeys = Object.keys(DATA.prices);
    const wanted = marketCommodity || commodityFor(view);
    const commodity = DATA.prices[wanted] ? wanted : commodityKeys[0];
    const priceData = DATA.prices[commodity];
    const estimate = view?.supported ? estimateFor(view) : null;
    const currentMonth = today().getMonth();
    const firstMonth = (currentMonth + 1) % 12;
    const prices = livePrices(commodity);
    const realPrices = isReal(prices) && prices.data?.monthly?.length ? prices.data : null;
    const points = realPrices
      ? realPrices.monthly.map((row) => ({ value: row.value, label: months[row.month - 1], full: `${months[row.month - 1]} ${row.yearTh}` }))
      : Array.from({ length: 12 }, (_, index) => ({ value: priceData.series[(firstMonth + index) % 12], label: months[(firstMonth + index) % 12], full: months[(firstMonth + index) % 12] }));
    const values = points.map((point) => point.value);
    const lastIndex = values.length - 1;
    const minValue = Math.min(...values);
    const maxValue = Math.max(...values);
    const selectedIndex = Math.max(0, Math.min(lastIndex, marketSelectedIndex));
    const delta = LOGIC.priceDelta(realPrices ? values : priceData.series);
    const deltaBase = points.length >= 2 ? ` (${points[lastIndex].label} เทียบ ${points[lastIndex - 1].label})` : "";
    const deltaSeries = realPrices ? values : priceData.series;
    const deltaBaht = deltaSeries.length >= 2 ? Math.round(Number(deltaSeries[deltaSeries.length - 1]) - Number(deltaSeries[deltaSeries.length - 2])) : null;
    const deltaText = !deltaBaht ? `ราคาเท่าเดิม${deltaBase}` : `${deltaBaht > 0 ? "▲ ขึ้น" : "▼ ลง"} ${thaiNumber(Math.abs(deltaBaht))} บาท${deltaBase}`;
    const chart = points.map((point, index) => {
      const value = point.value;
      const height = 12 + (maxValue === minValue ? 50 : (value - minValue) / (maxValue - minValue) * 65);
      return `<button class="proto-chart-item ${index === lastIndex ? "proto-is-current" : ""} ${index === selectedIndex ? "proto-is-selected" : ""}" data-proto-action="market-point" data-chart-index="${index}" data-chart-month="${point.label}" data-chart-value="${value}" aria-label="${point.full} ${thaiNumber(value)} บาท/ตัน" title="${point.full} ${thaiNumber(value)} บาท/ตัน"><span class="proto-chart-bar" style="height:${height}%"></span><span class="proto-chart-month">${index % 3 === lastIndex % 3 || index === lastIndex ? point.label : ""}</span></button>`;
    }).join("");
    const markets = liveMarkets(commodity);
    const realMarkets = isReal(markets) && Array.isArray(markets.data) && markets.data.length ? markets.data : null;
    const freshness = state.degraded ? `ราคาล่าสุด ${thaiDate(LOGIC.addDays(today(), -3))} · รออัปเดต`
      : realPrices ? `ราคาเฉลี่ยทั้งประเทศ · สศก. · ดึงมาเมื่อ ${thaiTime(prices.fetchedAt)}`
        : hasRealPrice(commodity) ? `ราคาเฉลี่ยทั้งประเทศ · สศก. · อัปเดต ${thaiDate(today())} · ตัวอย่าง`
          : "ราคานี้เป็นตัวอย่าง";
    const title = cycle?.status === "harvested" && cycle.harvest ? `<section class="proto-section"><h2 class="proto-section-title">ผลจริงรอบนี้</h2><dl class="proto-output-list"><div class="proto-output-pair"><dt>ผลผลิต</dt><dd>${thaiNumber(cycle.harvest.yieldKg)} กก.</dd></div><div class="proto-output-pair"><dt>ราคาขาย</dt><dd>${thaiNumber(cycle.harvest.priceBahtPerTon)} บาท/ตัน</dd></div><div class="proto-output-pair"><dt>ต้นทุนจริง</dt><dd>${thaiNumber(cycle.harvest.actualCostBaht)} บาท</dd></div><div class="proto-output-pair"><dt>ขายแล้ว</dt><dd>${thaiNumber(cycle.harvest.soldKg || 0)} กก.</dd></div><div class="proto-output-pair"><dt>กำไร (จากที่ขายได้จริง)</dt><dd>${thaiNumber((Number(cycle.harvest.soldKg) || 0) / 1000 * Number(cycle.harvest.priceBahtPerTon || 0) - Number(cycle.harvest.actualCostBaht || 0))} บาท</dd></div></dl></section>` : "";
    const outputs = estimate ? LOGIC.computeProfit(estimate) : null;
    const latestValue = realPrices?.weekly ? Math.round(realPrices.weekly.value) : values[lastIndex];
    const selectedMonth = points[selectedIndex]?.full || "";
    const selectedValue = values[selectedIndex];
    const priceCaption = realPrices
      ? `ราคาเฉลี่ยทั้งประเทศ${realPrices.weekly ? ` สัปดาห์ที่ ${realPrices.weekly.week} ${months[realPrices.weekly.month - 1]} ${realPrices.weekly.yearTh}` : ""} · ${sourceLink(prices.source)} · กราฟรายเดือน`
      : hasRealPrice(commodity) ? `ราคาเฉลี่ยทั้งประเทศ ${months[currentMonth]} · สศก. · ตัวอย่าง`
        : "ยังไม่มีราคาจริงของข้าวชนิดนี้ ถามราคาที่จุดรับซื้อก่อนขาย";
    const buyerRows = realMarkets ? realMarkets.map((buyer) => `<article class="proto-buyer"><span class="proto-row-icon">${icon("pin")}</span><span class="proto-buyer-info"><strong>${esc(buyer.market)}</strong><small>ที่มา สศก. · ${esc(buyer.province || "—")} · <span class="proto-nowrap">${esc(thaiDate(buyer.date))}</span></small></span><strong>${thaiNumber(buyer.priceTon)} บาท/ตัน</strong></article>`).join("")
      : `<p class="proto-empty">ยังไม่มีข้อมูลจุดรับซื้อ</p>`;
    const buyerTitle = realMarkets ? "จุดรับซื้อ · ราคารายวัน สศก." : "จุดรับซื้อใกล้แปลง";
    return `<div class="proto-pane"><div class="proto-segmented" role="group" aria-label="มุมมองตลาด"><button data-proto-action="market-price" aria-pressed="${marketMode === "price"}">ราคา</button><button data-proto-action="market-calc" aria-pressed="${marketMode === "profit"}">คำนวณกำไร</button></div>
      ${marketMode === "price" ? `<section class="proto-section proto-price-card"><div class="proto-price-eyebrow">${esc(priceData.label)} · ${esc(priceData.moisture)}${realPrices ? "" : ` ${sampleTag}`}</div><div class="proto-price-line"><strong>${thaiNumber(latestValue)}</strong><span>${esc(priceData.unit)}</span><span class="proto-price-delta proto-delta-${delta.dir}">${deltaText}</span></div><p class="proto-price-caption">${priceCaption}</p><label class="proto-field">สินค้า<select data-proto-input="market-commodity">${commodityKeys.map((key) => `<option value="${key}" ${key === commodity ? "selected" : ""}>${esc(DATA.prices[key].label)}</option>`).join("")}</select></label><p class="proto-chart-selected" aria-live="polite">ราคาเฉลี่ยเดือน ${selectedMonth} · ${thaiNumber(selectedValue)} บาท/ตัน</p><div class="proto-chart" aria-label="ราคาเฉลี่ย ${values.length} เดือน">${chart}</div><p class="proto-hint">แตะที่แท่งเพื่อดูราคาแต่ละเดือน</p></section>
      <section class="proto-section"><h2 class="proto-section-title">${buyerTitle}</h2>${realMarkets ? `<div class="proto-rows">${buyerRows}</div>` : buyerRows}</section>${outputs ? `<section class="proto-section"><button class="proto-profit-summary" data-proto-action="market-calc"><span class="proto-row-icon">${icon("chart")}</span><span class="proto-row-text"><strong>${cycle.status === "harvested" ? "ประมาณการก่อนขาย (ไม่ใช่ผลจริง)" : "ประมาณกำไรรอบนี้"}</strong><small>ประมาณ ${thaiNumber(outputs.netProfit)} บาท · ขายเท่าทุนที่ ${thaiNumber(outputs.breakEven)} บาท/ตัน</small></span><span class="proto-row-chevron">${icon("chevron-down")}</span></button></section>` : ""}${title}${renderFooter(freshness, { fresh: true, stale: state.degraded })}` : `${gate() || profitWaiting() || (estimate ? renderProfitForm(view, estimate) : `<section class="proto-section"><h2 class="proto-section-title">${esc(view.source.name)}</h2>${parcelPicker(view.source)}<p class="proto-copy">ยังวางแผนพืชนี้ไม่ได้ (${esc(view.source.cropLabel)})</p></section>`)}${renderFooter(freshness, { fresh: true, stale: state.degraded })}`}</div>`;
  }

  // Default numbers must never stand in for saved ones that have not arrived.
  function profitWaiting() {
    const status = STORE.getStatus();
    const text = ["idle", "loading"].includes(status) ? "กำลังโหลดตัวเลขที่บันทึกไว้…" : status === "failed" ? "ยังโหลดตัวเลขที่บันทึกไว้ไม่ได้" : "";
    return text ? `<section class="proto-section"><p class="proto-copy">${text}</p></section>` : "";
  }

  function parcelPicker(parcel) {
    return `<label class="proto-field">เลือกแปลงคำนวณ<select name="marketParcel" data-proto-input="market-parcel">${allParcels().map((item) => `<option value="${esc(item.id)}" ${item.id === parcel.id ? "selected" : ""}>${esc(item.name)} · ${esc(item.areaText)}</option>`).join("")}</select></label>`;
  }

  // Says where the suggested price comes from, until the farmer types another one.
  function priceBasis(view, estimate) {
    if (Number(estimate.priceBahtPerTon) !== Number(defaultEstimate(view).priceBahtPerTon)) return "";
    const label = DATA.prices[view.parcel.commodityId]?.label || "";
    const text = isReal(livePrices(view.parcel.commodityId)) ? `ตัวเลขที่ใส่ไว้คือราคา${label}เฉลี่ยทั้งประเทศ จาก สศก. แก้เป็นราคาที่คุณขายได้` : `ราคาตัวอย่างของ${label} ไม่ใช่ราคาจริง ใส่ราคาที่จุดรับซื้อให้คุณก่อนดูกำไร`;
    return `<p class="proto-hint" data-proto-price-basis>${text}</p>`;
  }

  function renderProfitForm(view, estimate) {
    const outputs = LOGIC.computeProfit(estimate);
    const output = (name, label, value, decimals = 0) => `<div class="proto-output-pair"><dt>${label}</dt><dd data-proto-out="${name}" class="${value < 0 ? "proto-danger-text" : ""}">${value == null ? "—" : `${thaiNumber(value, decimals)} ${outputUnits[name]}`}${value < 0 ? " · ขาดทุน" : ""}</dd></div>`;
    const scenario = (label, value) => `<li class="proto-scenario-row"><span>${label}</span><strong class="${value < 0 ? "proto-danger-text" : ""}">${thaiNumber(value)} บาท${value < 0 ? " · ขาดทุน" : ""}</strong></li>`;
    const picker = parcelPicker(view.source);
    return `<section class="proto-section"><h2 class="proto-section-title">ผลผลิตและราคา</h2>${picker}<div class="proto-form-grid proto-profit-fields"><label class="proto-field">พื้นที่ (ไร่)<input type="number" min="0" step="0.01" name="areaRai" value="${esc(estimate.areaRai)}"></label><label class="proto-field">คาดว่าจะเก็บได้ (กก./ไร่)<input type="number" min="0" step="1" name="yieldKgPerRai" value="${esc(estimate.yieldKgPerRai)}"></label><label class="proto-field">ราคาขาย (บาท/ตัน)<input type="number" min="0" step="1" name="priceBahtPerTon" value="${esc(estimate.priceBahtPerTon)}"></label></div>${priceBasis(view, estimate)}<p class="proto-hint">แก้ตัวเลขเพื่อดูผลทันที</p><div class="proto-profit-status" data-proto-profit-status role="status">${profitStatusHtml(view)}</div></section>
      <section class="proto-section"><h2 class="proto-section-title"><span>ต้นทุน</span><span class="proto-section-meta">บาท รวมทั้งแปลง</span></h2><div class="proto-profit-form"><div class="proto-cost-grid">${Object.entries(costNames).map(([key, label]) => `<label class="proto-field"><span class="proto-cost-label"><span>${label} (บาท)</span>${key === "householdLabor" ? `<span class="proto-inline-tag">ไม่ใช่เงินสด</span>` : ""}</span><input type="number" min="0" step="1" name="cost-${key}" value="${esc(estimate.costs?.[key] ?? 0)}"></label>`).join("")}</div></div></section>
      <section class="proto-section"><h2 class="proto-section-title">ผลลัพธ์</h2><div class="proto-profit-net"><span>กำไรสุทธิ</span><strong class="${outputs.netProfit < 0 ? "proto-danger-text" : ""}"><span data-proto-out="netProfit">${thaiNumber(outputs.netProfit)}${outputs.netProfit < 0 ? " · ขาดทุน" : ""}</span> บาท</strong></div><dl class="proto-output-list">${output("tons", "ผลผลิตรวม", outputs.tons, 2)}${output("revenue", "รายรับ", outputs.revenue)}${output("cashCost", "ต้นทุนเงินสด", outputs.cashCost)}${output("totalCost", "ต้นทุนรวม", outputs.totalCost)}${output("cashProfit", "กำไรเงินสด", outputs.cashProfit)}${output("netPerRai", "กำไรต่อไร่", outputs.netPerRai)}${output("breakEven", "ขายเท่าทุนที่", outputs.breakEven)}</dl><ul class="proto-scenario-list">${scenario("ราคาลด 10%", outputs.scenarios.priceDown10)}${scenario("ผลผลิตลด 15%", outputs.scenarios.yieldDown15)}${scenario("ทั้งสองอย่าง", outputs.scenarios.both)}</ul></section>`;
  }

  function refreshProfitOutputs() {
    const view = marketView();
    if (!view?.supported) return;
    const result = LOGIC.computeProfit(estimateFor(view));
    const values = { tons: result.tons, revenue: result.revenue, cashCost: result.cashCost, totalCost: result.totalCost, cashProfit: result.cashProfit, netProfit: result.netProfit, netPerRai: result.netPerRai, breakEven: result.breakEven };
    for (const [key, value] of Object.entries(values)) {
      const node = app.querySelector(`[data-proto-out="${key}"]`);
      if (!node) continue;
      node.textContent = value == null ? "—" : `${thaiNumber(value, key === "tons" ? 2 : 0)}${key === "netProfit" ? "" : ` ${outputUnits[key]}`}${value < 0 ? " · ขาดทุน" : ""}`;
      node.classList.toggle("proto-danger-text", value < 0);
    }
    const scenarios = app.querySelector(".proto-scenario-list");
    if (scenarios) scenarios.innerHTML = `<li class="proto-scenario-row"><span>ราคาลด 10%</span><strong class="${result.scenarios.priceDown10 < 0 ? "proto-danger-text" : ""}">${thaiNumber(result.scenarios.priceDown10)} บาท${result.scenarios.priceDown10 < 0 ? " · ขาดทุน" : ""}</strong></li><li class="proto-scenario-row"><span>ผลผลิตลด 15%</span><strong class="${result.scenarios.yieldDown15 < 0 ? "proto-danger-text" : ""}">${thaiNumber(result.scenarios.yieldDown15)} บาท${result.scenarios.yieldDown15 < 0 ? " · ขาดทุน" : ""}</strong></li><li class="proto-scenario-row"><span>ทั้งสองอย่าง</span><strong class="${result.scenarios.both < 0 ? "proto-danger-text" : ""}">${thaiNumber(result.scenarios.both)} บาท${result.scenarios.both < 0 ? " · ขาดทุน" : ""}</strong></li>`;
  }

  function setMarketSelection(button) {
    const index = Number(button.dataset.chartIndex);
    if (!Number.isInteger(index)) return;
    marketSelectedIndex = index;
    app.querySelectorAll(".proto-chart-item").forEach((node) => node.classList.toggle("proto-is-selected", node === button));
    const selected = app.querySelector(".proto-chart-selected");
    if (selected) selected.textContent = `ราคาเฉลี่ยเดือน ${button.dataset.chartMonth} · ${thaiNumber(button.dataset.chartValue)} บาท/ตัน`;
  }

  // --- Ask ---

  const askKey = () => (!askGeneral && currentParcel()?.id) || "general";
  function askSuggestions() {
    const view = askKey() === "general" ? null : currentView();
    return window.ProtoAsk.suggestionsFor({ crop: view?.crop, stage: view && stageIndex(view) });
  }
  const askHelpers = () => ({ esc, icon, now: Date.now(), suggestions: askSuggestions() });

  function renderAi(view) {
    if (session.login !== "signed-in") return `<div class="proto-pane">${gate()}</div>`;
    const general = askKey() === "general";
    const context = general ? "ถามเรื่องเกษตรทั่วไป ไม่ผูกกับแปลงไหน"
      : view.supported ? `${cropName(view.crop)} ${PARCELS.varietyText(view.varietyLabel)} · ${plantingText(view)} · ระยะ${stageText(view)} · น้ำ: ${waterText(view)}` : view.source.cropLabel;
    const options = allParcels().map((parcel) => `<option value="${esc(parcel.id)}" ${!general && parcel.id === view.source.id ? "selected" : ""}>${esc(parcel.name)}</option>`).join("");
    const firstUse = readAskNotice() ? "" : `<p class="proto-hint" data-ask-first>คำถามและรูปภาพจะส่งให้ AI ของ FarmerAI ตอบ ห้ามพิมพ์ข้อมูลส่วนตัว</p>`;
    return `<div class="proto-pane proto-ai-pane"><section class="proto-section"><div class="proto-ask-head"><label class="proto-field">ถามเรื่อง<select data-proto-input="ask-parcel">${options}<option value="general" ${general ? "selected" : ""}>ถามทั่วไป</option></select></label><button class="proto-icon-button" type="button" data-proto-action="ask-clear" aria-label="ล้างบทสนทนา">${icon("trash")}</button></div><p class="proto-copy">${esc(context)}</p>${firstUse}</section>
      <section class="proto-section proto-chat-section" aria-label="บทสนทนา"><div class="proto-chat" aria-live="polite" data-ask-chat></div></section>
      <div class="proto-composer"><div class="proto-composer-note" role="status" data-ask-notice></div><div class="proto-attachments" data-ask-attachments></div><div class="proto-composer-row"><label class="proto-photo-control" aria-label="ถ่ายหรือเลือกรูป">${icon("camera")}<input class="proto-photo-input" type="file" accept="image/*" multiple aria-label="ถ่ายหรือเลือกรูป"></label><input class="proto-ai-input" aria-label="พิมพ์คำถาม" placeholder="พิมพ์คำถาม" maxlength="1000" enterkeyhint="send" autocomplete="off" value="${esc(askDraft)}"><button class="proto-send-button" type="button" data-proto-action="ai-send" aria-label="ส่ง">${icon("send")}</button></div></div></div>`;
  }

  function readAskNotice() {
    try { return window.localStorage.getItem(ASK_NOTICE_KEY) === "1"; } catch { return false; }
  }

  // Answers arrive while the next question is being typed, so only the changed parts are redrawn, never the input.
  function refreshAsk() {
    if (route.tab !== "ask") return;
    const chat = app.querySelector("[data-ask-chat]");
    if (!chat) return;
    const askState = ASK.getState();
    const main = app.querySelector("#proto-main");
    const nearEnd = chat.dataset.count !== undefined && main.scrollHeight - main.scrollTop - main.clientHeight < 120;
    const put = (node, html) => { if (askDrawn.get(node) === html) return false; askDrawn.set(node, html); node.innerHTML = html; return true; };
    const first = askState.status === "ready" && askShownKey !== askState.key;
    if (first) askShownKey = askState.key;
    const grew = chat.dataset.count !== undefined && Number(chat.dataset.count) < askState.messages.length;
    const changed = put(chat, window.ProtoAsk.chatHtml(askState, askHelpers()));
    chat.dataset.count = String(askState.messages.length);
    put(app.querySelector("[data-ask-attachments]"), window.ProtoAsk.attachmentsHtml(askState, askHelpers()));
    const low = askState.status === "ready" && askState.remaining !== null && askState.remaining <= 5 ? `วันนี้ถามได้อีก ${askState.remaining} ครั้ง` : "";
    app.querySelector("[data-ask-notice]").textContent = askState.notice || low;
    const ready = askState.status === "ready";
    app.querySelector(".proto-ai-input").disabled = askState.status === "closed";
    app.querySelector(".proto-photo-input").disabled = !ready || askState.sending;
    app.querySelector('[data-proto-action="ai-send"]').disabled = !ready || askState.sending || askState.pending;
    app.querySelector('[data-proto-action="ask-clear"]').hidden = !ready || !askState.messages.length;
    chat.querySelectorAll("[data-ask-retry]").forEach((node) => { node.disabled = askState.sending || askState.pending; });
    // A photo that finishes loading changes no message, so the reader stays put.
    const fresh = askShownMessages !== askState.messages;
    askShownMessages = askState.messages;
    if (changed && fresh && (first || grew || nearEnd)) main.scrollTop = main.scrollHeight;
    if (changed) {
      askPhotoWatcher.disconnect();
      chat.querySelectorAll("[data-ask-photo-wait]").forEach((node) => askPhotoWatcher.observe(node));
    }
  }

  async function askNow(text) {
    const { ok } = await ASK.send(text);
    if (!ok) return false;
    try { window.localStorage.setItem(ASK_NOTICE_KEY, "1"); } catch { /* the line simply shows again */ }
    app.querySelector("[data-ask-first]")?.remove();
    return true;
  }

  async function sendQuestion() {
    const text = askDraft;
    if (!text.trim() && !ASK.getState().photos.length) return showToast("พิมพ์คำถามหรือแนบรูปก่อน");
    if (!await askNow(text)) return;
    // Words typed while the question was on its way stay.
    if (askDraft !== text) return;
    askDraft = "";
    const input = app.querySelector(".proto-ai-input");
    if (input) input.value = "";
  }

  async function clearThread(button) {
    button.disabled = true;
    const result = await ASK.clear();
    closeOverlay();
    if (result.ok) showToast("ล้างแล้ว");
  }

  function plantingText(view) {
    if (view.unanswered) return "ยังไม่ได้ตอบว่าปลูกหรือยัง";
    const start = cycleStart(view.cycle);
    return view.cycle.plantedDate ? `ปลูก ${thaiDate(view.cycle.plantedDate)}` : start ? `แผน ${thaiDate(start)}` : "ยังไม่มีแผนปลูก";
  }

  function stageIndex(view) {
    if (view.unanswered || !view.varietyId || (view.cycle.plantedDate && LOGIC.computeStages(view.varietyId, view.cycle.plantedDate, DATA).tooLate)) return null;
    const start = cycleStart(view.cycle) || defaultPlan().A;
    const stages = LOGIC.computeStages(view.varietyId, start, DATA);
    return LOGIC.currentStage(view.cycle.status, stages, start, today());
  }

  function stageText(view) {
    const maize = view.crop === "maize";
    return ["วางแผน", "ปลูก", maize ? "เจริญเติบโต" : "แตกกอ", maize ? "ออกไหม" : "ออกดอก", "เก็บเกี่ยว"][stageIndex(view)] || "ยังไม่ทราบ";
  }

  function waterText(view) {
    const { confirmed, access } = view.water;
    return !confirmed ? (view.water.confirmedAt ? "ยังไม่แน่ใจ" : "ยังไม่ได้ตอบ") : access === "yes" ? "มีน้ำเสริม" : access === "no" ? "ใช้น้ำฝนอย่างเดียว" : "ยังไม่แน่ใจ";
  }

  function showToast(message) {
    toastNode.textContent = message;
    const composer = route.tab === "ask" ? app.querySelector(".proto-composer") : null;
    toastNode.style.bottom = composer ? `${Math.round(window.innerHeight - composer.getBoundingClientRect().top + 8)}px` : "";
    toastNode.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toastNode.hidden = true; }, 2800);
  }

  function openOverlay(title, body, options = {}) {
    activeSheet = options.kind || "sheet";
    overlay.innerHTML = `<section class="proto-sheet ${options.kind === "dialog" ? "proto-dialog" : ""}" role="dialog" aria-modal="true" aria-labelledby="proto-sheet-title"><header class="proto-sheet-header"><h2 class="proto-sheet-title" id="proto-sheet-title">${esc(title)}</h2><button class="proto-icon-button" data-proto-action="close-sheet" aria-label="ปิด">${icon("close")}</button></header><div class="proto-sheet-body">${body}</div>${options.footer ? `<footer class="proto-sheet-footer">${options.footer}</footer>` : ""}</section>`;
    overlay.hidden = false;
    app.inert = true;
    setTabBarHidden(Boolean(overlay.querySelector("input, select, textarea")));
    const focusable = overlay.querySelector("input:not([disabled]),select:not([disabled]),textarea:not([disabled]),button:not([disabled])");
    if (focusable) requestAnimationFrame(() => focusable.focus());
  }

  function closeOverlay() {
    overlay.hidden = true;
    overlay.replaceChildren();
    activeSheet = null;
    app.inert = false;
    setTabBarHidden(false);
    if (liveRenderDeferred) { liveRenderDeferred = false; requestAnimationFrame(scheduleRender); }
  }

  function openSwitchSheet() {
    const selectedId = currentParcel()?.id;
    const body = allParcels().map((parcel) => {
      const view = viewFor(parcel);
      const selected = selectedId === parcel.id;
      const statusClass = view.cycle.status === "harvested" ? "proto-tag-ok" : "proto-tag-pending";
      const detail = [view.supported ? `${cropName(view.crop)} ${PARCELS.varietyText(view.varietyLabel)}` : parcel.cropLabel, parcel.areaText].filter(Boolean).join(" · ");
      return `<button class="proto-parcel-choice" data-proto-parcel="${esc(parcel.id)}" ${selected ? 'aria-current="true"' : ""}><span class="proto-row-icon">${icon("parcels")}</span><span class="proto-parcel-copy"><strong>${esc(parcel.name)}</strong><small>${esc(detail)}</small></span><span class="proto-status-pill ${statusClass}">${esc(statusText(view))}</span><span class="proto-selected-check">${selected ? icon("confirm") : ""}</span></button>`;
    }).join("");
    openOverlay("เลือกแปลง", body);
  }

  function openMenu() {
    const body = `<div class="proto-menu-list">
      <button class="proto-menu-item" data-proto-action="account"><span class="proto-row-icon">${icon("account")}</span><span class="proto-menu-copy"><strong>บัญชี</strong></span></button>
      <button class="proto-menu-item" data-proto-action="alert-settings"><span class="proto-row-icon">${icon("settings")}</span><span class="proto-menu-copy"><strong>ตั้งค่าการแจ้งเตือน</strong></span></button>
      <button class="proto-menu-item" data-proto-action="survey"><span class="proto-row-icon">${icon("survey")}</span><span class="proto-menu-copy"><strong>แบบประเมิน</strong></span></button>
      <div class="proto-menu-divider" role="separator"></div>
      <button class="proto-menu-item" data-proto-action="sim-date"><span class="proto-row-icon">${icon("calendar")}</span><span class="proto-menu-copy"><strong>วันที่จำลอง</strong><small>${state.simulatedDate ? esc(thaiDate(state.simulatedDate)) : "ใช้วันที่จริง"}</small></span></button>
      <button class="proto-menu-item" data-proto-action="live-refresh"><span class="proto-row-icon">${icon("redo")}</span><span class="proto-menu-copy"><strong>ดึงข้อมูลใหม่</strong><small>พยากรณ์ฝน ฝนย้อนหลัง และราคา</small></span></button>
      <button class="proto-menu-item" data-proto-action="live-sources"><span class="proto-row-icon">${icon("layers")}</span><span class="proto-menu-copy"><strong>แหล่งข้อมูล</strong><small>ดูว่าตัวเลขแต่ละอย่างมาจากไหน</small></span></button>
      <button class="proto-menu-item" data-proto-action="degraded" aria-pressed="${state.degraded}"><span class="proto-row-icon proto-is-warn">${icon("warn")}</span><span class="proto-menu-copy"><strong>จำลองว่าดึงข้อมูลไม่ได้</strong></span><span class="proto-switch-state">${state.degraded ? "เปิด" : "ปิด"}</span><span class="proto-switch-track" aria-hidden="true"></span></button>
      <button class="proto-menu-item" data-proto-action="about"><span class="proto-row-icon">${icon("info")}</span><span class="proto-menu-copy"><strong>เกี่ยวกับหน้านี้</strong></span></button>
    </div>`;
    openOverlay("เมนู", body);
  }

  let tambonList = null;
  let tambonLoad = null;

  // Tambon/amphoe names for the address picker, read once from the existing layer file.
  function loadTambonList() {
    if (tambonList) return Promise.resolve(tambonList);
    if (!tambonLoad) {
      tambonLoad = fetch("data/layers/tambon.geojson")
        .then((response) => { if (!response.ok) throw new Error("tambon"); return response.json(); })
        .then((body) => {
          const byAmphoe = {};
          (body.features || []).forEach((feature) => {
            const amphoe = String(feature.properties?.amphoe || "").trim();
            const tambon = String(feature.properties?.tambon || "").trim();
            if (!amphoe || !tambon) return;
            (byAmphoe[amphoe] = byAmphoe[amphoe] || new Set()).add(tambon);
          });
          tambonList = Object.fromEntries(Object.keys(byAmphoe).sort((a, b) => a.localeCompare(b, "th")).map((amphoe) => [amphoe, [...byAmphoe[amphoe]].sort((a, b) => a.localeCompare(b, "th"))]));
          return tambonList;
        })
        .catch(() => { tambonLoad = null; return null; });
    }
    return tambonLoad;
  }

  function addressFields(address, list) {
    if (!list) {
      return `<label class="proto-field">อำเภอ<input name="accountAmphoe" value="${esc(address.amphoe)}" maxlength="120"></label>
        <label class="proto-field">ตำบล<input name="accountTambon" value="${esc(address.tambon)}" maxlength="120"></label>`;
    }
    // A saved name that is not in the list (typed by an officer) stays selectable, so saving never drops it.
    const options = (names, current) => (current && !names.includes(current) ? [current, ...names] : names)
      .map((name) => `<option value="${esc(name)}" ${name === current ? "selected" : ""}>${esc(name)}</option>`).join("");
    return `<label class="proto-field">อำเภอ<select name="accountAmphoe" data-proto-input="account-amphoe"><option value="">— เลือกอำเภอ —</option>${options(Object.keys(list), address.amphoe)}</select></label>
      <label class="proto-field">ตำบล<select name="accountTambon" ${address.amphoe ? "" : "disabled"}><option value="">${address.amphoe ? "— เลือกตำบล —" : "เลือกอำเภอก่อน"}</option>${options(list[address.amphoe] || [], address.tambon)}</select></label>`;
  }

  function accountContact() {
    const { contact } = STORE.getExtras();
    return { phone: contact.phone || "", moo: contact.moo ?? "", village: contact.village || "", amphoe: contact.district || "", tambon: contact.subdistrict || "" };
  }

  function accountBody(profile, list) {
    const contact = accountContact();
    const contactFields = STORE.getStatus() === "ready" ? `<label class="proto-field">โทรศัพท์<input name="accountPhone" type="tel" inputmode="tel" value="${esc(contact.phone)}" autocomplete="tel" maxlength="20"></label>
      <fieldset class="proto-account-address"><legend>ที่อยู่ (ไม่บังคับ)</legend>
        <label class="proto-field">จังหวัด<input name="accountProvince" value="พะเยา" readonly aria-readonly="true" tabindex="-1" class="proto-field-fixed"></label>
        <div class="proto-account-area" data-proto-account-area>${addressFields(contact, list)}</div>
        <label class="proto-field">หมู่บ้าน<input name="accountVillage" value="${esc(contact.village)}" maxlength="120"></label>
        <label class="proto-field">หมู่ที่<input name="accountMoo" type="number" inputmode="numeric" min="1" max="99" step="1" value="${esc(contact.moo)}"></label>
      </fieldset>` : `<p class="proto-hint">ตอนนี้ยังแก้เบอร์โทรและที่อยู่ไม่ได้</p>`;
    return `<form class="proto-account-form" data-proto-account-form novalidate>
      <div class="proto-account-names">
        <label class="proto-field">ชื่อ *<input name="accountFirstName" value="${esc(profile.firstName || "")}" autocomplete="given-name" maxlength="120" required></label>
        <label class="proto-field">นามสกุล *<input name="accountLastName" value="${esc(profile.lastName || "")}" autocomplete="family-name" maxlength="120" required></label>
      </div>
      ${contactFields}
      <p class="proto-form-error" data-proto-account-error hidden></p>
    </form>`;
  }

  async function openAccountSheet() {
    if (session.login !== "signed-in") return showToast("เข้าสู่ระบบผ่าน LINE ก่อน");
    openOverlay("บัญชี", `<p class="proto-copy" data-proto-account-loading>กำลังโหลด…</p>`);
    const userId = session.userId;
    const loading = overlay.querySelector("[data-proto-account-loading]");
    let list = null;
    try {
      const [{ profile }, names] = await Promise.all([window.MapApi.getUserProfile(), loadTambonList()]);
      if (userId !== session.userId || !loading.isConnected) return;
      accountProfile = profile;
      list = names;
    } catch {
      if (loading.isConnected) loading.textContent = "โหลดข้อมูลบัญชีไม่สำเร็จ ปิดแล้วลองอีกครั้ง";
      return;
    }
    openOverlay("บัญชี", accountBody(accountProfile, list), { footer: `<button class="proto-button proto-button-primary proto-primary-cta" data-proto-action="account-save">บันทึก</button>` });
  }

  function onAccountAmphoeChange(select) {
    const area = overlay.querySelector("[data-proto-account-area]");
    if (!area || !tambonList) return;
    area.innerHTML = addressFields({ amphoe: select.value, tambon: "" }, tambonList);
    area.querySelector('[name="accountTambon"]:not([disabled])')?.focus();
  }

  async function saveAccountForm(button) {
    const form = overlay.querySelector("[data-proto-account-form]");
    if (!form) return;
    const value = (name) => String(form.querySelector(`[name="${name}"]`)?.value || "").trim();
    const error = form.querySelector("[data-proto-account-error]");
    const refuse = (message, name) => {
      error.textContent = message;
      error.hidden = false;
      form.querySelector(`[name="${name}"]`)?.focus();
    };
    error.hidden = true;
    const firstName = value("accountFirstName");
    const lastName = value("accountLastName");
    if (!firstName || !lastName) return refuse("กรุณากรอกชื่อและนามสกุล", firstName ? "accountLastName" : "accountFirstName");
    const hasContact = Boolean(form.querySelector('[name="accountPhone"]'));
    const phone = value("accountPhone").replace(/[\s-]/g, "");
    const moo = value("accountMoo");
    if (phone && !/^0\d{8,9}$/.test(phone)) return refuse("เบอร์โทรต้องขึ้นต้นด้วย 0 และมี 9–10 หลัก", "accountPhone");
    if (moo && !/^[1-9]\d?$/.test(moo)) return refuse("หมู่ที่ต้องเป็นเลข 1–99", "accountMoo");
    const contact = { phone: phone || null, moo: moo ? Number(moo) : null, village: value("accountVillage") || null, district: value("accountAmphoe") || null, subdistrict: value("accountTambon") || null };
    let renamed = false;
    const saved = await runSave(button, async () => {
      if (hasContact) await STORE.saveContact(contact);
      if (firstName !== accountProfile.firstName || lastName !== accountProfile.lastName) {
        accountProfile = (await window.MapApi.saveUserProfile({ firstName, lastName })).profile;
        renamed = true;
      }
    }, "บันทึกบัญชีแล้ว");
    // The main app's own forms prefill the owner's name from this profile.
    if (saved && renamed) { window.MapUserProfile.reset(); await window.MapUserProfile.ensure(); }
  }

  async function saveSetting(target) {
    const next = settings();
    const name = target.name.replace("setting-", "");
    if (name === "quiet") next.quietHours = target.checked;
    else if (name === "sendTo") next.sendTo = target.value;
    else next.alerts[name] = target.checked;
    const inputs = Array.from(overlay.querySelectorAll('[name^="setting-"]'));
    inputs.forEach((input) => { input.disabled = true; });
    const saved = await runSave(null, () => STORE.saveSettings(next), "บันทึกแล้ว");
    if (!saved) {
      if (target.type === "checkbox") target.checked = !target.checked;
      else target.value = settings().sendTo;
    }
    inputs.forEach((input) => { input.disabled = false; });
    if (target.isConnected) target.focus();
  }

  function openAlertSettings() {
    if (session.login !== "signed-in") return showToast("เข้าสู่ระบบผ่าน LINE ก่อน");
    const current = settings();
    const rows = [
      ["A1", "น้ำอาจไม่พอช่วงออกดอก"], ["A2", "ฝนน้อยกว่าปกติ 7 วันข้างหน้า"], ["A3", "ใกล้เก็บเกี่ยว"], ["A4", "เตือนงานในแปลง"], ["forecast", "พยากรณ์ฝน"],
    ].map(([id, label]) => `<label class="proto-setting-row"><span>${esc(label)}</span><input type="checkbox" name="setting-${id}" ${current.alerts[id] !== false ? "checked" : ""}></label>`).join("");
    const body = `<div class="proto-settings-form">${rows}<label class="proto-setting-row"><span>ไม่เตือนช่วง 21:00–06:00</span><input type="checkbox" name="setting-quiet" ${current.quietHours ? "checked" : ""}></label><label class="proto-field">ช่องทาง<select name="setting-sendTo"><option value="line" ${current.sendTo === "line" ? "selected" : ""}>LINE</option><option value="app" ${current.sendTo === "app" ? "selected" : ""}>ในแอปเท่านั้น</option></select></label><p class="proto-hint">${STORE.getExtras().lineAlerts ? "ถ้าเลือก LINE จะส่งไม่เกินวันละ 1 ข้อความ ช่วง 7 โมงเช้าถึง 6 โมงเย็น" : "ตอนนี้คำเตือนขึ้นในหน้านี้เท่านั้น ยังไม่ส่งไปที่ LINE"}</p></div>`;
    openOverlay("ตั้งค่าการแจ้งเตือน", body);
  }

  function renderSurvey() {
    const items = DATA.survey.items;
    const ratings = items.filter((item) => item.type === "rating");
    const summary = PARCELS.surveySummary(surveyAnswers, items);
    if (surveySummaryOpen) return `<div class="proto-survey-summary"><p class="proto-eyebrow">สรุปแบบประเมิน</p><p class="proto-survey-stat">ตอบแล้ว ${summary.answered} ข้อ</p><p class="proto-copy">ยังไม่ได้ใช้ ${summary.na} ข้อ</p><p class="proto-copy">คะแนนเฉลี่ย ${summary.average == null ? "—" : `${thaiNumber(summary.average, 1)} จาก 5`}</p><label class="proto-field">${esc(items.find((item) => item.type === "text")?.prompt || "ความเห็นเพิ่มเติม")} <span class="proto-muted">(ไม่บังคับ)</span><textarea name="survey-note" rows="3">${esc(surveyAnswers[items.find((item) => item.type === "text")?.id] || "")}</textarea></label><button class="proto-button proto-button-primary proto-primary-cta" data-proto-action="survey-submit">ส่งแบบประเมิน</button></div>`;
    const item = ratings[Math.min(surveyIndex, ratings.length - 1)];
    const selected = surveyAnswers[item.id];
    const choices = DATA.survey.levels.map((level) => `<button class="proto-survey-choice" data-proto-action="survey-answer" data-survey-value="${esc(level.value)}" aria-pressed="${String(selected) === String(level.value)}"><span class="proto-survey-number">${level.value === "na" ? "—" : level.value}</span><span>${esc(level.label)}</span></button>`).join("");
    return `<div class="proto-survey-question"><p class="proto-eyebrow">ข้อ ${surveyIndex + 1} จาก 8</p><h3>${esc(item.prompt)}</h3><div class="proto-survey-choices">${choices}</div><div class="proto-survey-nav">${surveyIndex > 0 ? `<button class="proto-button proto-button-neutral" data-proto-action="survey-prev">ย้อนกลับ</button>` : ""}<button class="proto-button proto-button-primary" data-proto-action="survey-next" ${selected === undefined ? "disabled" : ""}>ถัดไป</button></div></div>`;
  }

  function openSurvey() {
    if (session.login !== "signed-in") return showToast("เข้าสู่ระบบผ่าน LINE ก่อน");
    const saved = STORE.getExtras();
    surveyIndex = 0;
    surveyAnswers = { ...saved.survey, ...surveyAnswers };
    surveySummaryOpen = Boolean(saved.surveySubmittedAt);
    openOverlay("แบบประเมิน", renderSurvey(), { footer: "" });
    overlay.querySelector(".proto-sheet-body")?.classList.add("proto-survey-body");
  }

  function openSourcesSheet() {
    const parcel = currentParcel();
    const commodity = marketCommodity || commodityFor(currentView());
    const statusLabel = (result) => !result ? ["กำลังโหลด", "proto-tag-pending"]
      : result.status === "live" ? ["ข้อมูลจริง", "proto-tag-ok"]
        : result.status === "cached" ? ["ข้อมูลจริง (ดึงไว้ก่อนหน้านี้)", "proto-tag-ok"]
          : result.status === "snapshot" ? ["ข้อมูลจริง (ดึงไว้ก่อนหน้านี้)", "proto-tag-ok"] : [result.data?.length === 0 ? "ยังไม่มีข้อมูล" : "ตัวอย่าง", "proto-tag-pending"];
    const rows = [
      ["พยากรณ์ฝน 3 วัน", liveForecast(parcel), "Open-Meteo · CC BY 4.0 · ใช้ได้เฉพาะงานไม่เชิงพาณิชย์", "https://open-meteo.com/"],
      ["ฝนรายวันย้อนหลัง 2559–2568", liveHistory(parcel), "NASA POWER · กริดราว 50 กม.", "https://power.larc.nasa.gov/"],
      [`ราคา ${DATA.prices[commodity]?.label || ""}`, livePrices(commodity), "สศก. · ราคาเฉลี่ยทั้งประเทศ · CC BY-NC · ไม่ได้อัปเดตเองทุกวัน", "https://catalog.oae.go.th/"],
      ["ราคารายจุดรับซื้อ", liveMarkets(commodity), commodity === "maize_feed" ? "สศก. · ราคารายวัน · CC BY-NC" : "ตอนนี้มีเฉพาะข้าวโพดเลี้ยงสัตว์", "https://catalog.oae.go.th/"],
      ["อายุพันธุ์และช่วงปลูก", { status: "reference" }, "กรมการข้าว · กรมวิชาการเกษตร · ผู้เชี่ยวชาญยังไม่ได้ตรวจ", "https://rkb.ricethailand.go.th/"],
    ];
    const body = `<div class="proto-source-list">${rows.map(([title, result, note, url]) => {
      const [label, className] = result?.status === "reference" ? ["เอกสารหน่วยงาน", "proto-tag-neutral"] : statusLabel(result);
      const fetched = result?.fetchedAt ? ` · ดึงข้อมูล ${esc(thaiTime(result.fetchedAt))}` : "";
      return `<div class="proto-source-row" data-proto-source-row><div class="proto-source-head"><strong>${esc(title)}</strong><span class="proto-status-pill ${className}">${label}</span></div><small>${esc(note)}${fetched}</small><a class="proto-source-link" href="${esc(url)}" target="_blank" rel="noopener">${esc(url.replace(/^https:\/\//, "").replace(/\/$/, ""))}</a></div>`;
    }).join("")}</div><p class="proto-hint">แผนที่ แปลง และแผนปลูก เป็นข้อมูลที่คุณบันทึกในแอป</p>`;
    openOverlay("แหล่งข้อมูล", body);
  }

  function openWaterSheet() {
    const view = currentView();
    if (!view) return;
    const water = view.water;
    const access = water.access || "unsure";
    const roles = ["เกษตรกร", "เจ้าหน้าที่เกษตร"];
    const currentRole = water.confirmedBy?.role || "เกษตรกร";
    const sourceSummary = water.sources.map((key) => waterNames[key]).concat(water.other ? [water.other] : []).filter(Boolean);
    const sources = `<div class="proto-water-sources"><span class="proto-water-sources-label">แหล่งน้ำของแปลง</span><strong>${sourceSummary.length ? esc(sourceSummary.join(" · ")) : "ยังไม่ได้ระบุ"}</strong><span class="proto-water-sources-edit">แก้ได้ที่หน้าแผนที่</span></div>`;
    const body = `<div class="proto-form-grid proto-water-form">${sources}
      <fieldset class="proto-fieldset"><legend>1. นอกจากฝน แปลงนี้มีน้ำใช้ไหม</legend><div class="proto-choice-list">${[["yes", "มี ใช้ได้"], ["no", "ไม่มี ใช้น้ำฝนอย่างเดียว"], ["unsure", "ไม่แน่ใจ"]].map(([value, label]) => `<label class="proto-choice"><input type="radio" name="waterAccess" value="${value}" ${access === value ? "checked" : ""}>${label}</label>`).join("")}</div></fieldset>
      <div class="proto-water-when-yes"><fieldset class="proto-fieldset"><legend>2. ใช้ได้ช่วงเดือนไหน</legend><div class="proto-inline-fields"><label class="proto-field">ตั้งแต่<select name="fromMonth"><option value="">เลือกเดือน</option>${months.map((month, i) => `<option value="${i + 1}" ${Number(water.fromMonth) === i + 1 ? "selected" : ""}>${month}</option>`).join("")}</select></label><label class="proto-field">ถึง<select name="toMonth"><option value="">เลือกเดือน</option>${months.map((month, i) => `<option value="${i + 1}" ${Number(water.toMonth) === i + 1 ? "selected" : ""}>${month}</option>`).join("")}</select></label></div></fieldset>
      <label class="proto-field">3. มีรอบส่งน้ำ หรือต้องสูบน้ำไหม<textarea name="waterLimits" placeholder="เช่น ชลประทานปล่อยทุก 7 วัน, ต้องสูบจากลำห้วย">${esc(water.limits || "")}</textarea></label></div>
      <fieldset class="proto-fieldset"><legend>ใครเป็นคนบอกข้อมูลนี้</legend><div class="proto-choice-list">${roles.map((role) => `<label class="proto-choice"><input type="radio" name="confirmedByRole" value="${role}" ${currentRole === role ? "checked" : ""}>${role}</label>`).join("")}</div><label class="proto-field">ชื่อ<input name="confirmedByName" value="${esc(water.confirmedBy?.name || "")}" placeholder="เช่น ลุงสม"></label></fieldset>
      <p class="proto-hint">ไม่แน่ใจก็ตอบได้ กลับมาแก้ทีหลังได้</p></div>`;
    openOverlay("แปลงนี้มีน้ำใช้ไหม", body, { footer: `<button class="proto-button proto-button-primary" data-proto-action="water-save">บันทึกคำตอบเรื่องน้ำ</button>` });
  }

  function openSimDateSheet() {
    const cycle = currentView()?.cycle;
    const reference = LOGIC.asDate(cycle?.plan?.[cycle.plan.selected || "A"] || defaultPlan().A);
    const year = reference.getFullYear();
    const body = `<div class="proto-form-grid"><label class="proto-field">วันที่จำลอง<input type="date" name="simulatedDate" value="${esc(state.simulatedDate || LOGIC.dateIso(today()))}"></label><div class="proto-wrap"><button class="proto-button proto-button-neutral" data-proto-action="sim-quick" data-sim-date="${year}-06-15">กลางเดือน มิ.ย.</button><button class="proto-button proto-button-neutral" data-proto-action="sim-quick" data-sim-date="${year}-10-25">ปลาย ต.ค.</button><button class="proto-button proto-button-neutral" data-proto-action="sim-quick" data-sim-date="${year}-11-25">ปลาย พ.ย.</button></div><button class="proto-button proto-button-neutral" data-proto-action="real-date">ใช้วันที่จริง</button><p class="proto-hint">ระหว่างใช้วันที่จำลอง ดูได้อย่างเดียว บันทึกไม่ได้</p></div>`;
    openOverlay("วันที่จำลอง", body, { footer: `<button class="proto-button proto-button-primary" data-proto-action="sim-date-save">ใช้วันที่นี้</button>` });
  }

  function setSimulatedDate(value) {
    flushProfit();
    planController?.forget();
    state.simulatedDate = value || null;
    saveUi();
    closeOverlay();
    render();
  }

  function estimateFor(view) {
    return profitDrafts.get(view.source.id) || view.cycle.estimate || defaultEstimate(view);
  }

  // Suggested numbers are shown but never saved until the farmer edits one of them.
  function defaultEstimate(view) {
    const defaults = LOGIC.estimateDefaults(view.parcel, DATA);
    const prices = livePrices(view.parcel.commodityId);
    const weekly = isReal(prices) ? Math.round(Number(prices.data?.weekly?.value)) : 0;
    return {
      ...defaults,
      ...(weekly > 0 ? { priceBahtPerTon: weekly } : {}),
      costs: Object.fromEntries(Object.entries(defaults.costs).map(([key, value]) => [key, Math.round(value)])),
    };
  }

  function profitStatusHtml(view) {
    const id = view.source.id;
    if (view.unanswered) return `<span class="proto-hint">ยังไม่ได้บันทึก ไปที่แผนปลูก แล้วตอบก่อนว่าปลูกหรือยัง</span><button class="proto-link-button" data-proto-action="profit-answer">ไปตอบ</button>`;
    if (!profitDrafts.has(id) && profitStatus.get(id) !== "saved") return "";
    if (state.simulatedDate) return `<span class="proto-hint">ยังไม่ได้บันทึก · ${SIM_BLOCKED}</span>`;
    const status = profitStatus.get(id);
    if (status === "saved") return `<span class="proto-hint">บันทึกแล้ว</span>`;
    if (status !== "saving") return `<span class="proto-hint">ยังไม่ได้บันทึก</span><button class="proto-link-button" data-proto-action="profit-retry">ลองอีกครั้ง</button>`;
    return `<span class="proto-hint">กำลังบันทึก</span>`;
  }

  function setProfitStatus(id, status) {
    profitStatus.set(id, status);
    const view = marketView();
    const node = app.querySelector("[data-proto-profit-status]");
    if (node && view?.source.id === id) node.innerHTML = profitStatusHtml(view);
  }

  function queueProfitSave(view) {
    const id = view.source.id;
    clearTimeout(profitTimer);
    profitTimer = null;
    if (view.unanswered || state.simulatedDate) return setProfitStatus(id, "blocked");
    setProfitStatus(id, "saving");
    profitTimerParcel = id;
    profitTimer = window.setTimeout(() => { profitTimer = null; void saveProfit(id); }, 1000);
  }

  function flushProfit() {
    if (!profitTimer) return;
    clearTimeout(profitTimer);
    profitTimer = null;
    void saveProfit(profitTimerParcel);
  }

  async function saveProfit(id) {
    const parcel = allParcels().find((item) => item.id === id);
    const sent = profitDrafts.get(id);
    if (!parcel || !sent) return;
    if (saveBlockedReason()) { setProfitStatus(id, "failed"); return; }
    setProfitStatus(id, "saving");
    try {
      await saveCycle(parcel, (cycle) => ({ ...cycle, estimate: sent }));
      if (profitDrafts.get(id) !== sent) return;
      profitDrafts.delete(id);
      setProfitStatus(id, "saved");
    } catch (error) {
      if (error.stale) return;
      if (!error.conflict) { setProfitStatus(id, "failed"); return; }
      profitDrafts.delete(id);
      profitStatus.delete(id);
      render();
      showToast(SAVE_CONFLICT);
    }
  }

  function handleAction(button) {
    const action = button.dataset.protoAction;
    if (action === "close-overlay" || action === "close-sheet") {
      closeOverlay();
      return;
    }
    if (action === "menu") return openMenu();
    if (action === "go-map") return go("#map");
    if (action === "plans-reload") { void loadPlans(); return; }
    if (action === "profit-retry") { void saveProfit(marketView().source.id); return; }
    if (action === "profit-answer") return go(`#plan/${encodeURIComponent(marketView().source.id)}`);
    if (action === "account") return openAccountSheet();
    if (action === "alert-settings") return openAlertSettings();
    if (action === "survey") return openSurvey();
    if (action === "survey-answer") {
      const item = DATA.survey.items.filter((entry) => entry.type === "rating")[surveyIndex];
      if (!item) return;
      surveyAnswers[item.id] = button.dataset.surveyValue === "na" ? "na" : Number(button.dataset.surveyValue);
      overlay.querySelector(".proto-sheet-body").innerHTML = renderSurvey();
      return;
    }
    if (action === "survey-prev") {
      surveyIndex = Math.max(0, surveyIndex - 1);
      overlay.querySelector(".proto-sheet-body").innerHTML = renderSurvey();
      return;
    }
    if (action === "survey-next") {
      const ratings = DATA.survey.items.filter((item) => item.type === "rating");
      const item = ratings[surveyIndex];
      if (item && surveyAnswers[item.id] === undefined) return showToast("เลือกคำตอบก่อนดำเนินการต่อ");
      if (surveyIndex >= ratings.length - 1) surveySummaryOpen = true;
      else surveyIndex += 1;
      overlay.querySelector(".proto-sheet-body").innerHTML = renderSurvey();
      return;
    }
    if (action === "survey-submit") {
      if (!PARCELS.surveyComplete(surveyAnswers, DATA.survey.items)) return showToast("ตอบแบบประเมินให้ครบก่อนส่ง");
      const noteId = DATA.survey.items.find((item) => item.type === "text")?.id;
      const note = overlay.querySelector('[name="survey-note"]')?.value.trim();
      if (noteId && note) surveyAnswers[noteId] = note;
      void runSave(button, () => STORE.saveSurvey(surveyAnswers), "บันทึกแบบประเมินแล้ว ขอบคุณครับ");
      return;
    }
    if (action === "switch-parcel") return openSwitchSheet();
    if (action === "confirm-water") return openWaterSheet();
    if (action === "sim-date") return openSimDateSheet();
    if (action === "sim-quick") return setSimulatedDate(button.dataset.simDate);
    if (action === "sim-date-save") {
      const value = overlay.querySelector('input[name="simulatedDate"]')?.value;
      if (!value) return showToast("กรุณาเลือกวันที่");
      return setSimulatedDate(value);
    }
    if (action === "real-date") return setSimulatedDate(null);
    if (action === "degraded") {
      state.degraded = !state.degraded;
      closeOverlay();
      render();
      return;
    }
    if (action === "live-sources") return openSourcesSheet();
    if (action === "live-refresh") {
      LIVE?.clearCache();
      resetLive();
      closeOverlay();
      render();
      showToast("กำลังดึงข้อมูลใหม่");
      return;
    }
    if (action === "about") return openOverlay("เกี่ยวกับหน้านี้", `<p class="proto-copy">แปลงและบัญชีในหน้านี้เป็นของคุณจริง แผนปลูก งานในแปลง และผลผลิตที่บันทึก จะเก็บไว้ในบัญชีของคุณ</p><ul class="proto-about-list"><li>ตอนดึงข้อมูลฝน เราส่งตำแหน่งแปลงคร่าว ๆ (ราว 1 กม.) ไปที่เว็บพยากรณ์ ไม่ส่งชื่อหรือข้อมูลส่วนตัว</li><li>คำแนะนำเรื่องปลูกเป็นคำแนะนำเบื้องต้น ผู้เชี่ยวชาญยังไม่ได้ตรวจ</li><li>หน้า “ถาม” ส่งคำถาม รูป และข้อมูลแปลง เช่น ชื่อแปลง พืช พันธุ์ วันปลูก และงานที่ทำ ให้ AI ของ OpenAI ตอบ ไม่ส่งชื่อคุณ เบอร์โทร หรือตำแหน่งแปลง</li><li>แอปเก็บข้อความถามตอบและรูปที่ส่งถามไว้ให้ย้อนดู 90 วัน แล้วลบ รูปเก็บใน Google Drive ของระบบ และอาจค้างในถังขยะต่ออีกราว 30 วัน</li><li>คำตอบจาก AI ผู้เชี่ยวชาญยังไม่ได้ตรวจ</li><li>${STORE.getExtras().lineAlerts ? "การเตือนทาง LINE ส่งเฉพาะคนที่เลือกไว้" : "การเตือนทาง LINE ยังไม่ส่งจริง"}</li></ul>`);
    if (action === "market-price") { flushProfit(); marketMode = "price"; marketParcelId = null; marketCommodity = null; render(); return; }
    if (action === "market-calc") { marketMode = "profit"; marketParcelId = currentParcel()?.id || null; render(); return; }
    if (action === "market-point") { setMarketSelection(button); return; }
    if (action === "ai-send") return void sendQuestion();
    if (action === "ask-reload") return void ASK.open(askKey());
    if (action === "ask-drop-photos") return ASK.dropReused();
    if (action === "ask-clear") return openOverlay("ล้างบทสนทนา", `<p class="proto-copy">ลบข้อความและรูปในห้องนี้ออกจากแอป กู้คืนไม่ได้ ถังขยะของที่เก็บรูปและระบบ AI อาจยังมีสำเนาอยู่ช่วงหนึ่ง</p>`, { kind: "dialog", footer: `<button class="proto-button proto-button-neutral" data-proto-action="close-sheet">ยกเลิก</button><button class="proto-button proto-button-primary" data-proto-action="ask-clear-confirm">ล้างจากแอป</button>` });
    if (action === "ask-clear-confirm") return void clearThread(button);
  }

  function saveWaterForm(button) {
    const form = overlay;
    const access = form.querySelector('input[name="waterAccess"]:checked')?.value || "unsure";
    const from = form.querySelector('[name="fromMonth"]')?.value;
    const to = form.querySelector('[name="toMonth"]')?.value;
    if (access === "yes" && (!from || !to)) return showToast("เลือกเดือนที่ใช้น้ำได้ (ข้อ 2)");
    const water = {
      access, confirmed: access !== "unsure",
      fromMonth: from ? Number(from) : null, toMonth: to ? Number(to) : null,
      limits: form.querySelector('[name="waterLimits"]')?.value.trim() || "",
      confirmedBy: { role: form.querySelector('input[name="confirmedByRole"]:checked')?.value || "เกษตรกร", name: form.querySelector('[name="confirmedByName"]')?.value.trim() || "" },
      confirmedAt: LOGIC.dateIso(today()),
    };
    const parcel = currentParcel();
    void runSave(button, () => saveCycle(parcel, (cycle) => ({ ...cycle, water })), water.confirmed ? "บันทึกคำตอบเรื่องน้ำแล้ว" : "บันทึกแล้ว รู้เรื่องน้ำเมื่อไรกลับมาแก้ได้");
  }

  function updateEstimate(target) {
    const view = marketView();
    if (!view?.supported) return;
    const current = estimateFor(view);
    const estimate = { ...current, costs: { ...current.costs } };
    const value = target.value === "" ? 0 : Number(target.value);
    if (target.name.startsWith("cost-")) estimate.costs[target.name.slice(5)] = value;
    else if (["areaRai", "yieldKgPerRai", "priceBahtPerTon"].includes(target.name)) estimate[target.name] = value;
    else return;
    profitDrafts.set(view.source.id, estimate);
    queueProfitSave(view);
    refreshProfitOutputs();
  }

  document.addEventListener("click", (event) => {
    const tab = event.target.closest("[data-proto-tab]");
    if (tab) { setTab(tab.dataset.protoTab); return; }
    const planParcel = event.target.closest("[data-plan-parcel]");
    if (planParcel) { go(`#plan/${encodeURIComponent(planParcel.dataset.planParcel)}`); return; }
    const parcelChoice = event.target.closest("[data-proto-parcel]");
    if (parcelChoice) {
      state.selectedParcelId = parcelChoice.dataset.protoParcel;
      if (route.tab === "plan" && route.parcelId) {
        route = { tab: "plan", parcelId: state.selectedParcelId };
        writeHash(`#plan/${encodeURIComponent(state.selectedParcelId)}`);
      }
      flushProfit();
      marketParcelId = state.selectedParcelId;
      marketCommodity = null;
      closeOverlay();
      saveUi();
      render();
      return;
    }
    const removePhoto = event.target.closest("[data-ask-remove-photo]");
    if (removePhoto) { ASK.removePhoto(Number(removePhoto.dataset.askRemovePhoto)); return; }
    const askPhoto = event.target.closest("[data-ask-photo-view]");
    if (askPhoto) return openOverlay("รูปที่ส่ง", `<img class="proto-photo-full" src="${esc(askPhoto.dataset.askPhotoView)}" alt="รูปที่ส่งพร้อมคำถาม">`);
    const photoRetry = event.target.closest("[data-ask-photo-retry]");
    if (photoRetry) return void ASK.loadPhoto(photoRetry.dataset.askPhotoRetry);
    const retry = event.target.closest("[data-ask-retry]");
    if (retry) { void ASK.retry(retry.dataset.askRetry); return; }
    const rate = event.target.closest("[data-ask-rate]");
    if (rate) return void ASK.rate(rate.dataset.askId, rate.dataset.askRate);
    const suggest = event.target.closest("[data-ask-suggest]");
    if (suggest) return void askNow(suggest.dataset.askSuggest);
    const action = event.target.closest("[data-proto-action]");
    if (!action) {
      if (event.target === overlay) closeOverlay();
      return;
    }
    event.preventDefault();
    if (action.dataset.protoAction === "water-save") return saveWaterForm(action);
    if (action.dataset.protoAction === "account-save") return void saveAccountForm(action);
    handleAction(action);
  });

  document.addEventListener("change", (event) => {
    const target = event.target;
    if (target.matches('[data-proto-input="account-amphoe"]')) { onAccountAmphoeChange(target); return; }
    if (target.matches('[data-proto-input="market-parcel"]')) {
      flushProfit();
      marketParcelId = target.value;
      state.selectedParcelId = target.value;
      saveUi();
      marketCommodity = null;
      render(); return;
    }
    if (target.matches('[data-proto-input="market-commodity"]')) { marketCommodity = target.value; marketSelectedIndex = 11; render(); return; }
    if (target.name?.startsWith("setting-")) { void saveSetting(target); return; }
    if (target.matches('[data-proto-input="ask-parcel"]')) {
      askGeneral = target.value === "general";
      if (!askGeneral) { state.selectedParcelId = target.value; saveUi(); }
      askDraft = "";
      target.blur();
      render(); return;
    }
    if (target.matches(".proto-photo-input")) {
      const files = [...(target.files || [])];
      target.value = "";
      void ASK.addPhotos(files);
    }
  });

  document.addEventListener("input", (event) => {
    const target = event.target;
    if (target.matches(".proto-ai-input")) { askDraft = target.value; return; }
    if (target.name === "survey-note") { const id = DATA.survey.items.find((item) => item.type === "text")?.id; if (id) surveyAnswers[id] = target.value; return; }
    if (target.closest(".proto-profit-form, .proto-profit-fields")) updateEstimate(target);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing && event.target.matches?.(".proto-ai-input")) {
      event.preventDefault();
      if (!app.querySelector('[data-proto-action="ai-send"]').disabled) void sendQuestion();
      return;
    }
    if (event.key === "Escape" && !overlay.hidden) {
      closeOverlay();
    }
  });

  document.addEventListener("focusin", (event) => {
    const chartPoint = event.target.closest?.('[data-proto-action="market-point"]');
    if (chartPoint) setMarketSelection(chartPoint);
  });

  document.addEventListener("focusin", () => requestAnimationFrame(updateTabBar));
  document.addEventListener("focusout", () => requestAnimationFrame(updateTabBar));
  new MutationObserver(updateTabBar).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  window.addEventListener("resize", updateTabBar);
  window.addEventListener("pagehide", flushProfit);
  let shownDay = LOGIC.dateIso(new Date());
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { ASK.close(); return flushProfit(); }
    if (route.tab === "ask" && session.login === "signed-in") void ASK.open(askKey());
    const day = LOGIC.dateIso(new Date());
    if (day !== shownDay) { shownDay = day; scheduleRender(); }
  });

  // LIFF still needs the address as it is until login has settled, so the hash is read and written only after that.
  function onLoginSettled(next) {
    settled = true;
    session = next;
    window.addEventListener("hashchange", () => go(window.location.hash));
    if (tabChosen) { writeHash(`#${route.tab}`); render(); } else open(routeInfo());
  }

  render();
  void BRIDGE.start({ onLoginSettled, onChange: onSession });
})();



