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

  if (!LOGIC.isPrototypeHost(window.location.hostname)) {
    window.location.replace("index.html");
    return;
  }

  let storage;
  try { storage = window.localStorage; } catch {
    storage = { getItem() { throw new Error("storage unavailable"); }, setItem() { throw new Error("storage unavailable"); }, removeItem() { throw new Error("storage unavailable"); } };
  }
    const loaded = LOGIC.loadState(storage, DATA, new Date());
  const state = loaded.state;
  let persistent = loaded.persistent;
  let activeSheet = null;
  let toastTimer = null;
  let marketMode = "price";
  let marketParcelId = null;
  const marketTouched = new Set();
  const marketCropByParcel = {};
  let marketCommodity = null;
  let marketSelectedIndex = 11;
  let chatMessages = [];
  let photoUrl = null;
  let route = { tab: "map", draw: false };
  let lastRenderKey = "";
  let mapController = null;
  let planController = null;
  let tabBarForcedHidden = false;
  let surveyIndex = 0;
  let surveySummaryOpen = false;
  let settingsNeedRefresh = false;
  applyRoundedDefaultCosts();

  const esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const allParcels = () => PARCELS.allParcels(state, DATA);
  const currentParcel = () => allParcels().find((parcel) => parcel.id === state.selectedParcelId) || allParcels()[0] || DATA.parcels[0];
  const parcelState = (parcel = currentParcel()) => {
    const id = typeof parcel === "string" ? parcel : parcel.id;
    const source = typeof parcel === "string" ? allParcels().find((item) => item.id === id) : parcel;
    return state.parcels[id] || state.userParcels.find((item) => item.id === id) || { water: source?.water || {}, cycle: source?.cycle || {} };
  };
  const currentCycle = (parcel = currentParcel()) => parcelState(parcel).cycle;
  const cropFor = (parcel = currentParcel(), cycle = currentCycle(parcel)) => cycle.plan?.crop || parcel.crop;
  const cropName = (crop) => crop === "rice" ? "ข้าว" : "ข้าวโพด";
  const today = () => {
    const date = LOGIC.asDate(state.simulatedDate || new Date());
    date.setHours(9, 0, 0, 0);
    return date;
  };
  const waterFor = (parcel = currentParcel()) => parcelState(parcel).water;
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
  const varietyFor = (id) => DATA.varieties[id] || DATA.varieties[currentParcel().varietyId];
  const cycleSeasonDate = (parcel = currentParcel()) => {
    const cycle = currentCycle(parcel);
    return cycle.plantedDate || cycle.plan?.[cycle.plan.selected || "A"] || state.defaultPlan.A;
  };
  const cycleSeason = (parcel = currentParcel()) => LOGIC.seasonLabel(cropFor(parcel), cycleSeasonDate(parcel));
  const statusText = (status) => ({ planning: "ยังไม่ได้วางแผน", planned: "วางแผนปลูกแล้ว", planted: "กำลังปลูก", harvested: "เก็บเกี่ยวแล้ว" })[status] || "ยังไม่ได้วางแผน";
  const compareTableRole = ["tab", "le"].join("");
  const LIVE = window.ProtoLive || null;
  const liveData = { forecast: {}, history: {}, prices: {}, markets: {} };
  const livePending = new Set();
  let liveRenderDeferred = false;
  const isReal = (result) => Boolean(result) && ["live", "cached", "snapshot"].includes(result.status);
  const parcelCentroid = (parcel) => PARCELS.centroid(parcel.polygon || parcel.points || []);
  const commodityFor = (parcel = currentParcel(), cycle = currentCycle(parcel)) => (cropFor(parcel, cycle) === "maize" ? "maize_feed" : parcel.commodityId);
  const liveParcelKey = (parcel = currentParcel()) => PARCELS.liveKey(...parcelCentroid(parcel));
  const liveForecast = (parcel = currentParcel()) => liveData.forecast[liveParcelKey(parcel)] || null;
  const liveHistory = (parcel = currentParcel()) => liveData.history[liveParcelKey(parcel)] || null;
  const livePrices = (commodity) => liveData.prices[commodity] || null;
  const liveMarkets = (commodity) => liveData.markets[commodity] || null;
  const sourceLink = (source) => `<a class="proto-source-link" href="${esc(source.url)}" target="_blank" rel="noopener">${esc(source.label)}</a>`;
  const visibleAlerts = (alerts) => alerts.filter((alert) => state.settings?.alerts?.[alert.id] !== false);

  function needLive(kind, key, load) {
    const id = `${kind}:${key}`;
    const existing = liveData[kind][key];
    if (existing && existing.degraded === Boolean(state.degraded)) return;
    if (livePending.has(id)) return;
    livePending.add(id);
    const requestedDegraded = Boolean(state.degraded);
    load().then((result) => {
      livePending.delete(id);
      if (requestedDegraded !== Boolean(state.degraded)) return;
      liveData[kind][key] = { ...result, degraded: requestedDegraded };
      if (kind === "prices" && isReal(result)) applyLivePrice(key, result);
      scheduleLiveRender();
    }, () => { livePending.delete(id); });
  }

  function requestLive() {
    if (!LIVE) return;
    LIVE.setDegraded(Boolean(state.degraded));
    const parcel = currentParcel();
    const [lat, lon] = parcelCentroid(parcel);
    const key = liveParcelKey(parcel);
    needLive("forecast", key, () => LIVE.getForecast(lat, lon));
    needLive("history", key, () => LIVE.getRainHistory(lat, lon));
    const commodity = marketCommodity || commodityFor(parcel);
    needLive("prices", commodity, () => LIVE.getPrices(commodity));
    needLive("markets", commodity, () => LIVE.getMarketPrices(commodity));
  }

  function applyLivePrice(commodity, result) {
    const weekly = Math.round(Number(result.data?.weekly?.value));
    if (!Number.isFinite(weekly) || weekly <= 0) return;
    let changed = false;
    for (const parcel of DATA.parcels) {
      const cycle = state.parcels?.[parcel.id]?.cycle;
      if (!cycle?.estimate || commodityFor(parcel, cycle) !== commodity) continue;
      const demoDefaults = LOGIC.estimateDefaults({ ...parcel, crop: cropFor(parcel, cycle), commodityId: commodity }, DATA);
      if (estimateMatchesDefaults(cycle.estimate, demoDefaults)) {
        cycle.estimate = { ...cycle.estimate, priceBahtPerTon: weekly };
        changed = true;
      }
    }
    if (changed) save();
  }

  function scheduleLiveRender() {
    const active = document.activeElement;
    const typing = active && app.contains(active) && /^(INPUT|SELECT|TEXTAREA)$/.test(active.tagName);
    if (typing || !overlay.hidden) { liveRenderDeferred = true; return; }
    liveRenderDeferred = false;
    render();
  }

  function anyRealData() {
    const parcel = currentParcel();
    const commodity = marketCommodity || commodityFor(parcel);
    return [liveForecast(parcel), liveHistory(parcel), livePrices(commodity), liveMarkets(commodity)].some(isReal);
  }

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

  function save() {
    if (!persistent) return;
    if (!LOGIC.saveState(storage, state)) persistent = false;
  }

  function routeInfo(hash = window.location.hash) {
    const value = String(hash || "").replace(/^#/, "");
    if (value === "map/draw") return { tab: "map", draw: true };
    if (value === "map" || !value) return { tab: "map", draw: false };
    if (value === "plan") return { tab: "plan", draw: false };
    if (value.startsWith("plan/")) {
      const id = decodeURIComponent(value.slice(5));
      const exists = allParcels().some((parcel) => parcel.id === id);
      return exists ? { tab: "plan", parcelId: id, draw: false } : { tab: "plan", draw: false, unknownParcel: true };
    }
    if (value === "price" || value === "ask") return { tab: value, draw: false };
    return { tab: "map", draw: false, invalid: true };
  }

  function go(hash) {
    const normalized = String(hash).startsWith("#") ? String(hash) : `#${hash}`;
    const nextRoute = routeInfo(normalized);
    if (route.draw && !nextRoute.draw && mapController?.cancelDrawIfNeeded?.(normalized)) return;
    route = nextRoute;
    if (route.unknownParcel) {
      window.history.replaceState(null, "", `${window.location.pathname}#plan`);
      route = { tab: "plan", draw: false };
    } else if (window.location.hash !== normalized) window.history.replaceState(null, "", `${window.location.pathname}${normalized}`);
    state.tab = route.tab;
    if (route.parcelId) state.selectedParcelId = route.parcelId;
    if (!overlay.hidden) closeOverlay();
    save();
    render();
    if (nextRoute.unknownParcel) showToast("ไม่พบแปลงนี้");
    if (nextRoute.invalid) showToast("ไม่พบหน้านี้");
  }

  function setTabBarHidden(hidden) {
    tabBarForcedHidden = Boolean(hidden);
    const tabBar = app.querySelector(".proto-tabbar");
    if (tabBar) tabBar.hidden = tabBarForcedHidden || (!overlay.hidden && Boolean(overlay.querySelector("input, select, textarea")));
  }

  const appContext = {
    state: () => state, save, render, today: () => today(), data: DATA, logic: LOGIC, parcels: PARCELS, live: LIVE,
    icon, showToast, openOverlay, closeOverlay, go, allParcels, setCloseGuard,
    parcelState: (id) => parcelState(id), setTabBarHidden, openWaterSheet,
    liveForecast: (id) => liveForecast(allParcels().find((item) => item.id === id) || currentParcel()),
    liveHistory: (id) => liveHistory(allParcels().find((item) => item.id === id) || currentParcel()),
    visibleAlerts, thaiDate: (value) => thaiDate(value), thaiNumber: (value, decimals = 0) => thaiNumber(value, decimals),
  };

  function setTab(tab, updateHash = true) {
    if (!tabNames[tab]) tab = "map";
    if (route.draw && tab !== "map" && mapController?.cancelDrawIfNeeded?.(`#${tab}`)) return;
    if (tab !== state.tab && !overlay.hidden) closeOverlay();
    route = { tab, draw: false };
    state.tab = tab;
    save();
    if (updateHash && window.location.hash !== `#${tab}`) window.history.replaceState(null, "", `#${tab}`);
    if (tab !== "ask") clearPhotoPreview();
    render();
  }

  function render() {
    const parcel = currentParcel();
    const cycle = currentCycle(parcel);
    const variety = varietyFor(cycle.plan?.variety || parcel.varietyId);
    const dateLine = state.simulatedDate ? `<button class="proto-simbar" data-proto-action="real-date">วันที่จำลอง: ${esc(thaiDate(state.simulatedDate))} · ใช้วันที่จริง</button>` : "";
    const stale = state.degraded ? `<div class="proto-banner">โหมดจำลองขัดข้อง · หยุดสรุปที่ต้องใช้พยากรณ์ล่าสุด</div>` : "";
    // Keep the reader's place when the same screen is redrawn after a save or a choice.
    const renderKey = `${route.tab}|${route.parcelId || ""}|${route.tab === "price" ? marketMode : ""}`;
    const previousMain = app.querySelector("#proto-main");
    const keepScroll = previousMain && renderKey === lastRenderKey ? previousMain.scrollTop : 0;
    lastRenderKey = renderKey;
    if (mapController?.destroy) mapController.destroy();
    if (planController?.destroy) planController.destroy();
    const activeTab = route.tab;
    const mapScreen = activeTab === "map";
    const context = `<button class="proto-context" data-proto-action="switch-parcel"><span class="proto-context-icon">${icon("parcels")}</span><span class="proto-context-main"><strong>${esc(parcel.name)}</strong><span>${esc(cycleSeason(parcel))} · ${esc(variety.name)} · ${esc(parcel.areaText)}</span></span><span class="proto-context-chevron">${icon("chevron-down")}</span></button>`;
    const header = mapScreen ? "" : `<header class="proto-header"><h1 class="proto-title">${esc(titles[activeTab] || "FarmTech")}</h1><div class="proto-header-actions"><span class="proto-demo-badge">${anyRealData() ? "ข้อมูลจริงบางส่วน" : "ข้อมูลสาธิต"}</span><button class="proto-icon-button" data-proto-action="menu" aria-label="เมนู">${icon("ellipsis-vertical")}</button></div></header>${activeTab === "price" ? context : ""}${dateLine}`;
    const mapTop = mapScreen ? `<div class="proto-map-top-actions"><span class="proto-demo-badge">${anyRealData() ? "ข้อมูลจริงบางส่วน" : "ข้อมูลสาธิต"}</span><button class="proto-icon-button" data-proto-action="menu" aria-label="เมนู">${icon("ellipsis-vertical")}</button></div>` : "";
    app.innerHTML = `${header}<main class="proto-main${mapScreen ? " proto-main-map" : ""}" id="proto-main">${mapTop}${stale}${!persistent ? `<div class="proto-storage-note">เบราว์เซอร์นี้ไม่ให้จำข้อมูล — ข้อมูลจะหายเมื่อปิดหน้า</div>` : ""}${renderTab()}</main>
      <nav class="proto-tabbar" role="tablist" aria-label="เมนูหลัก" ${tabBarForcedHidden ? "hidden" : ""}>${["map", "plan", "price", "ask"].map((tab) => `<button class="proto-tab" role="tab" data-proto-tab="${tab}" aria-current="${activeTab === tab ? "page" : "false"}" aria-selected="${activeTab === tab}"><span class="proto-tab-icon">${icon(({ map: "map", plan: "calendar", price: "chart", ask: "ask" })[tab])}</span><span>${tabNames[tab]}</span></button>`).join("")}</nav>`;
    if (activeTab === "map" && window.ProtoMap) {
      mapController = mapController || window.ProtoMap.create(appContext);
      const host = document.createElement("div"); host.id = "proto-map-host"; host.className = "proto-map-host";
      app.querySelector("#proto-main").append(host);
      mapController.render(host);
      if (route.draw) mapController.startDraw();
    }
    if (activeTab === "plan" && window.ProtoPlan) {
      planController = planController || window.ProtoPlan.create(appContext);
      const host = document.createElement("div"); host.id = "proto-plan-host"; host.className = "proto-plan-host";
      app.querySelector("#proto-main").append(host);
      if (route.parcelId) planController.renderParcel(host, route.parcelId); else planController.renderList(host);
    }
    if (activeTab === "price" && marketMode === "profit") refreshProfitOutputs();
    if (keepScroll) { const main = app.querySelector("#proto-main"); if (main) main.scrollTop = keepScroll; }
    requestLive();
  }

  function renderTab() {
    if (state.tab === "price") return renderMarket();
    if (state.tab === "ask") return renderAi();
    return "";
  }

  function section(title, body, name = "") {
    return `<section class="proto-section"${name ? ` aria-label="${esc(name)}"` : ""}><h2 class="proto-section-title">${title}</h2>${body}</section>`;
  }

  function renderFooter(note = "", options = {}) {
    const className = options.fresh ? `proto-fresh${options.stale ? " is-stale" : ""}` : "proto-footer";
    return `<p class="${className}">${note ? `<span>${esc(note)}</span>` : ""}<span>เกณฑ์สาธิต v0.1 — ยังไม่ผ่านผู้เชี่ยวชาญ</span></p>`;
  }

  function renderMarket() {
    const parcel = marketMode === "profit" && marketParcelId ? (allParcels().find((item) => item.id === marketParcelId) || currentParcel()) : currentParcel();
    const cycle = currentCycle(parcel);
    const commodityKeys = Object.keys(DATA.prices);
    const selectedCrop = marketCropByParcel[parcel.id] || cropFor(parcel, cycle);
    marketCommodity = marketCommodity || (selectedCrop === "maize" ? "maize_feed" : parcel.commodityId);
    if (!DATA.prices[marketCommodity]) marketCommodity = commodityKeys[0];
    const priceData = DATA.prices[marketCommodity];
    const estimate = cycle.estimate || defaultEstimate(parcel, cycle);
    const currentMonth = today().getMonth();
    const firstMonth = (currentMonth + 1) % 12;
    const prices = livePrices(marketCommodity);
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
    const markets = liveMarkets(marketCommodity);
    const realMarkets = isReal(markets) && Array.isArray(markets.data) && markets.data.length ? markets.data : null;
    const buyers = DATA.buyers[marketCommodity] || [];
    const freshness = state.degraded ? `ราคาล่าสุด ${thaiDate(LOGIC.addDays(today(), -3))} · รออัปเดต`
      : realPrices ? `ราคาเฉลี่ยทั้งประเทศ · สศก. · ไฟล์ที่ดึงไว้ ${thaiTime(prices.fetchedAt)}`
        : `ราคาเฉลี่ยทั้งประเทศ · สศก. · อัปเดต ${thaiDate(today())} · ข้อมูลสาธิต`;
    const title = cycle.status === "harvested" && cycle.harvest ? `<section class="proto-section"><h2 class="proto-section-title">ผลจริงรอบนี้</h2><dl class="proto-output-list"><div class="proto-output-pair"><dt>ผลผลิต</dt><dd>${thaiNumber(cycle.harvest.yieldKg)} กก.</dd></div><div class="proto-output-pair"><dt>ราคาขาย</dt><dd>${thaiNumber(cycle.harvest.priceBahtPerTon)} บาท/ตัน</dd></div><div class="proto-output-pair"><dt>ต้นทุนจริง</dt><dd>${thaiNumber(cycle.harvest.actualCostBaht)} บาท</dd></div><div class="proto-output-pair"><dt>ขายแล้ว</dt><dd>${thaiNumber(cycle.harvest.soldKg || 0)} กก.</dd></div><div class="proto-output-pair"><dt>กำไร (จากที่ขายได้จริง)</dt><dd>${thaiNumber((Number(cycle.harvest.soldKg) || 0) / 1000 * Number(cycle.harvest.priceBahtPerTon || 0) - Number(cycle.harvest.actualCostBaht || 0))} บาท</dd></div></dl></section>` : "";
    const outputs = LOGIC.computeProfit(estimate);
    const latestValue = realPrices?.weekly ? Math.round(realPrices.weekly.value) : values[lastIndex];
    const selectedMonth = points[selectedIndex]?.full || "";
    const selectedValue = values[selectedIndex];
    const priceCaption = realPrices
      ? `ราคาเฉลี่ยทั้งประเทศ${realPrices.weekly ? ` สัปดาห์ที่ ${realPrices.weekly.week} ${months[realPrices.weekly.month - 1]} ${realPrices.weekly.yearTh}` : ""} · ${sourceLink(prices.source)} · กราฟรายเดือน`
      : `ราคาเฉลี่ยทั้งประเทศ ${months[currentMonth]} · สศก. · ข้อมูลสาธิต`;
    const buyerRows = realMarkets ? realMarkets.map((buyer) => `<article class="proto-buyer"><span class="proto-row-icon">${icon("pin")}</span><span class="proto-buyer-info"><strong>${esc(buyer.market)}</strong><small>ที่มา สศก. · ${esc(buyer.province || "—")} · <span class="proto-nowrap">${esc(thaiDate(buyer.date))}</span></small></span><strong>${thaiNumber(buyer.priceTon)} บาท/ตัน</strong></article>`).join("")
      : buyers.length ? buyers.map((buyer) => {
      const verifiedDate = Number.isInteger(buyer.verifiedDaysAgo) ? thaiDate(LOGIC.addDays(today(), -buyer.verifiedDaysAgo)) : "—";
      return `<article class="proto-buyer"><span class="proto-row-icon">${icon("pin")}</span><span class="proto-buyer-info"><strong>${esc(buyer.name)}</strong><small>ยืนยันโดย ${esc(buyer.verifiedBy)} · <span class="proto-nowrap">${esc(verifiedDate)}</span></small></span><strong>${thaiNumber(buyer.price)} บาท/ตัน</strong></article>`;
    }).join("") : `<p class="proto-empty">ยังไม่มีข้อมูลจุดรับซื้อสำหรับสินค้านี้</p>`;
    const buyerTitle = realMarkets ? "จุดรับซื้อ · ราคารายวัน สศก." : "จุดรับซื้อใกล้แปลง";
    return `<div class="proto-pane"><div class="proto-segmented" role="group" aria-label="มุมมองตลาด"><button data-proto-action="market-price" aria-pressed="${marketMode === "price"}">ราคา</button><button data-proto-action="market-calc" aria-pressed="${marketMode === "profit"}">คำนวณกำไร</button></div>
      ${marketMode === "price" ? `<section class="proto-section proto-price-card"><div class="proto-price-eyebrow">${esc(priceData.label)} · ${esc(priceData.moisture)}</div><div class="proto-price-line"><strong>${thaiNumber(latestValue)}</strong><span>${esc(priceData.unit)}</span><span class="proto-price-delta proto-delta-${delta.dir}">${deltaText}</span></div><p class="proto-price-caption">${priceCaption}</p><label class="proto-field">สินค้า<select data-proto-input="market-commodity">${commodityKeys.map((key) => `<option value="${key}" ${key === marketCommodity ? "selected" : ""}>${esc(DATA.prices[key].label)}</option>`).join("")}</select></label><p class="proto-chart-selected" aria-live="polite">ราคาเฉลี่ยเดือน ${selectedMonth} · ${thaiNumber(selectedValue)} บาท/ตัน</p><div class="proto-chart" aria-label="ราคาเฉลี่ย ${values.length} เดือน">${chart}</div><p class="proto-hint">แตะหรือเลือกแท่งเพื่ออ่านราคา</p></section>
      <section class="proto-section"><h2 class="proto-section-title">${buyerTitle}</h2><div class="proto-rows">${buyerRows}</div></section><section class="proto-section"><button class="proto-profit-summary" data-proto-action="market-calc"><span class="proto-row-icon">${icon("chart")}</span><span class="proto-row-text"><strong>${cycle.status === "harvested" ? "ประมาณการก่อนขาย (ไม่ใช่ผลจริง)" : "ประมาณกำไรรอบนี้"}</strong><small>ประมาณ ${thaiNumber(outputs.netProfit)} บาท · ราคาคุ้มทุน ${thaiNumber(outputs.breakEven)} บาท/ตัน</small></span><span class="proto-row-chevron">${icon("chevron-down")}</span></button></section>${title}${renderFooter(freshness, { fresh: true, stale: state.degraded })}` : `${renderProfitForm(estimate)}${renderFooter(freshness, { fresh: true, stale: state.degraded })}`}</div>`;
  }

  function renderProfitForm(estimate) {
    const outputs = LOGIC.computeProfit(estimate);
    const output = (name, label, value, decimals = 0) => `<div class="proto-output-pair"><dt>${label}</dt><dd data-proto-out="${name}" class="${value < 0 ? "proto-danger-text" : ""}">${value == null ? "—" : `${thaiNumber(value, decimals)} ${outputUnits[name]}`}${value < 0 ? " · ขาดทุน" : ""}</dd></div>`;
    const scenario = (label, value) => `<li class="proto-scenario-row"><span>${label}</span><strong class="${value < 0 ? "proto-danger-text" : ""}">${thaiNumber(value)} บาท${value < 0 ? " · ขาดทุน" : ""}</strong></li>`;
    const parcel = allParcels().find((item) => item.id === marketParcelId) || currentParcel();
    const picker = `<label class="proto-field">เลือกแปลงคำนวณ<select name="marketParcel" data-proto-input="market-parcel">${allParcels().map((item) => `<option value="${esc(item.id)}" ${item.id === parcel.id ? "selected" : ""}>${esc(item.name)} · ${esc(item.areaText)}</option>`).join("")}</select></label>`;
    const selectedCrop = marketCropByParcel[parcel.id] || cropFor(parcel);
    const cropField = `<label class="proto-field">ชนิดพืช<select name="marketCrop" data-proto-input="market-crop"><option value="rice" ${selectedCrop === "rice" ? "selected" : ""}>ข้าว</option><option value="maize" ${selectedCrop === "maize" ? "selected" : ""}>ข้าวโพด</option></select></label>`;
    return `<section class="proto-section"><h2 class="proto-section-title">ผลผลิตและราคา</h2>${picker}<div class="proto-form-grid proto-profit-fields"><label class="proto-field">พื้นที่ (ไร่)<input type="number" min="0" step="0.01" name="areaRai" value="${esc(estimate.areaRai)}"></label><label class="proto-field">ผลผลิตคาดหมาย (กก./ไร่)<input type="number" min="0" step="1" name="yieldKgPerRai" value="${esc(estimate.yieldKgPerRai)}"></label><label class="proto-field">ราคาขาย (บาท/ตัน)<input type="number" min="0" step="1" name="priceBahtPerTon" value="${esc(estimate.priceBahtPerTon)}"></label>${cropField}</div><p class="proto-hint">แก้ตัวเลขเพื่อดูผลทันที</p></section>
      <section class="proto-section"><h2 class="proto-section-title"><span>ต้นทุน</span><span class="proto-section-meta">บาท รวมทั้งแปลง</span></h2><div class="proto-profit-form"><div class="proto-cost-grid">${Object.entries(costNames).map(([key, label]) => `<label class="proto-field"><span class="proto-cost-label"><span>${label} (บาท)</span>${key === "householdLabor" ? `<span class="proto-inline-tag">ไม่ใช่เงินสด</span>` : ""}</span><input type="number" min="0" step="1" name="cost-${key}" value="${esc(estimate.costs?.[key] ?? 0)}"></label>`).join("")}</div></div></section>
      <section class="proto-section"><h2 class="proto-section-title">ผลลัพธ์</h2><div class="proto-profit-net"><span>กำไรสุทธิ</span><strong class="${outputs.netProfit < 0 ? "proto-danger-text" : ""}"><span data-proto-out="netProfit">${thaiNumber(outputs.netProfit)}${outputs.netProfit < 0 ? " · ขาดทุน" : ""}</span> บาท</strong></div><dl class="proto-output-list">${output("tons", "ผลผลิตรวม", outputs.tons, 2)}${output("revenue", "รายรับ", outputs.revenue)}${output("cashCost", "ต้นทุนเงินสด", outputs.cashCost)}${output("totalCost", "ต้นทุนรวม", outputs.totalCost)}${output("cashProfit", "กำไรเงินสด", outputs.cashProfit)}${output("netPerRai", "กำไรต่อไร่", outputs.netPerRai)}${output("breakEven", "ราคาคุ้มทุน", outputs.breakEven)}</dl><ul class="proto-scenario-list">${scenario("ราคาลด 10%", outputs.scenarios.priceDown10)}${scenario("ผลผลิตลด 15%", outputs.scenarios.yieldDown15)}${scenario("ทั้งสองอย่าง", outputs.scenarios.both)}</ul></section>`;
  }

  function refreshProfitOutputs() {
    const parcel = allParcels().find((item) => item.id === marketParcelId) || currentParcel();
    const cycle = currentCycle(parcel);
    if (!cycle.estimate) return;
    const result = LOGIC.computeProfit(cycle.estimate);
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

  function renderAi() {
    const parcel = currentParcel();
    const cycle = currentCycle();
    const crop = cropFor(parcel, cycle);
    const variety = varietyFor(cycle.plan?.variety || parcel.varietyId);
    const plantingDate = cycle.plantedDate || cycle.plan?.[cycle.plan.selected || "A"] || state.defaultPlan.A;
    const stages = LOGIC.computeStages(cycle.plan?.variety || parcel.varietyId, plantingDate, DATA);
    const stageIndex = LOGIC.currentStage(cycle.status, stages, cycle.plantedDate || plantingDate, today());
    const stageLabel = ["วางแผน", "ปลูก", crop === "maize" ? "เจริญเติบโต" : "แตกกอ", crop === "maize" ? "ออกไหม" : "ออกดอก", "เก็บเกี่ยว"][stageIndex];
    const contextConfirmed = Boolean(cycle.aiContextConfirmed);
    const water = waterFor(parcel);
    const waterStatus = !water.confirmed ? "รอยืนยัน" : water.access === "yes" ? "ยืนยันว่าเข้าถึงน้ำเสริมได้" : water.access === "no" ? "ยืนยันว่าไม่มีน้ำเสริม" : "ยังไม่แน่ใจ";
    const context = `${cropName(crop)} · ${variety.name} · ${cycle.plantedDate ? `ปลูก ${thaiDate(cycle.plantedDate)}` : cycle.plan ? `แผน ${thaiDate(cycle.plan[cycle.plan.selected || "A"])}` : "ยังไม่มีแผนปลูก"} · ระยะ ${stageLabel} · น้ำ ${waterStatus}`;
    const chat = chatMessages.map((message, index) => `<div class="proto-message ${message.user ? "proto-is-user" : ""}">${esc(message.text)}${message.sources ? `<div class="proto-source-list">${message.sources.map((source) => `<span class="proto-source-chip">${esc(source)}</span>`).join("")}</div>` : ""}${message.confidence ? `<p class="proto-small">${esc(message.confidence)}</p>` : ""}</div>${!message.user && index === chatMessages.length - 1 ? `<button class="proto-forward-button" data-proto-action="forward-officer">${icon("send")} ส่งต่อเจ้าหน้าที่</button>` : ""}`).join("");
    return `<div class="proto-pane proto-ai-pane"><section class="proto-section"><h2 class="proto-section-title">บริบทสำหรับคำตอบ</h2><p class="proto-copy">AI จะใช้ข้อมูลนี้ตอบ: ${esc(context)}</p><div class="proto-wrap"><button class="proto-button proto-button-primary proto-pill-button" data-proto-action="ai-confirm">ถูกต้อง</button><button class="proto-button proto-button-neutral proto-pill-button" data-proto-action="switch-parcel">เปลี่ยนแปลง</button>${contextConfirmed ? `<span class="proto-status-pill proto-tag-ok">ยืนยันแล้ว</span>` : ""}</div><p class="proto-hint">คำตอบทั้งหมดเป็นสคริปต์ตัวอย่าง ไม่ได้ส่งข้อมูลออกจากเครื่อง</p><p class="proto-hint">FarmerAI ตัวจริงอยู่ในเมนู LINE ด้วย</p></section>
      <section class="proto-section"><h2 class="proto-section-title">คำถามตัวอย่าง</h2><div class="proto-question-list">${DATA.aiScripts.questions.map((question) => `<button class="proto-question-chip" data-proto-question="${esc(question)}" ${contextConfirmed ? "" : "disabled"}>${esc(question)}</button>`).join("")}</div></section>
      <section class="proto-section proto-chat-section" aria-label="บทสนทนา"><div class="proto-chat" aria-live="polite">${chat || `<p class="proto-empty">ยืนยันบริบท แล้วเลือกคำถามตัวอย่างเพื่อเริ่มต้น</p>`}</div>${renderFooter()}</section>
      <div class="proto-composer"><label class="proto-photo-control" aria-label="ถ่ายหรือเลือกภาพอาการพืช">${icon("camera")}<input class="proto-photo-input" type="file" accept="image/*" aria-label="ถ่ายหรือเลือกภาพอาการพืช"></label><input class="proto-ai-input" aria-label="พิมพ์คำถาม" placeholder="พิมพ์คำถาม" ${contextConfirmed ? "" : "disabled"}><button class="proto-send-button" data-proto-action="ai-send" aria-label="ส่ง" ${contextConfirmed ? "" : "disabled"}>${icon("send")}</button></div></div>`;
  }

  function showToast(message) {
    toastNode.textContent = message;
    const composer = ["ai", "ask"].includes(state.tab) ? app.querySelector(".proto-composer") : null;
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

  let closeGuard = null;
  function setCloseGuard(fn) { closeGuard = typeof fn === "function" ? fn : null; }

  function closeOverlay() {
    closeGuard = null;
    if (photoUrl && activeSheet === "photo") clearPhotoPreview();
    overlay.hidden = true;
    overlay.replaceChildren();
    activeSheet = null;
    app.inert = false;
    setTabBarHidden(false);
    if (liveRenderDeferred) { liveRenderDeferred = false; requestAnimationFrame(render); }
  }

  function openSwitchSheet() {
    const body = allParcels().map((parcel) => {
      const cycle = currentCycle(parcel);
      const selected = state.selectedParcelId === parcel.id;
      const statusClass = cycle.status === "harvested" ? "proto-tag-ok" : "proto-tag-pending";
      return `<button class="proto-parcel-choice" data-proto-parcel="${esc(parcel.id)}" ${selected ? 'aria-current="true"' : ""}><span class="proto-row-icon">${icon("parcels")}</span><span class="proto-parcel-copy"><strong>${esc(parcel.name)}</strong><small>${esc(cropName(cropFor(parcel, cycle)))} · ${esc(varietyFor(cycle.plan?.variety || parcel.varietyId).name)} · ${esc(parcel.areaText)}</small></span><span class="proto-status-pill ${statusClass}">${esc(statusText(cycle.status))}</span><span class="proto-selected-check">${selected ? icon("confirm") : ""}</span></button>`;
    }).join("");
    openOverlay("เลือกแปลง", body);
  }

  function openMenu() {
    const body = `<div class="proto-menu-list">
      <button class="proto-menu-item" data-proto-action="account"><span class="proto-row-icon">${icon("account")}</span><span class="proto-menu-copy"><strong>บัญชี</strong><small>ข้อมูลสาธิต</small></span></button>
      <button class="proto-menu-item" data-proto-action="alert-settings"><span class="proto-row-icon">${icon("settings")}</span><span class="proto-menu-copy"><strong>ตั้งค่าการแจ้งเตือน</strong></span></button>
      <button class="proto-menu-item" data-proto-action="survey"><span class="proto-row-icon">${icon("survey")}</span><span class="proto-menu-copy"><strong>แบบประเมิน</strong></span></button>
      <div class="proto-menu-divider" role="separator"></div>
      <button class="proto-menu-item" data-proto-action="sim-date"><span class="proto-row-icon">${icon("calendar")}</span><span class="proto-menu-copy"><strong>วันที่จำลอง</strong><small>${state.simulatedDate ? esc(thaiDate(state.simulatedDate)) : "ใช้วันที่จริง"}</small></span></button>
      <button class="proto-menu-item" data-proto-action="live-refresh"><span class="proto-row-icon">${icon("redo")}</span><span class="proto-menu-copy"><strong>โหลดข้อมูลจริงใหม่</strong><small>ล้างข้อมูลพยากรณ์ ฝนย้อนหลัง และราคา</small></span></button>
      <button class="proto-menu-item" data-proto-action="live-sources"><span class="proto-row-icon">${icon("layers")}</span><span class="proto-menu-copy"><strong>แหล่งข้อมูล</strong><small>${anyRealData() ? "มีข้อมูลจริงบางส่วน" : "ตอนนี้ใช้ข้อมูลสาธิต"}</small></span></button>
      <button class="proto-menu-item" data-proto-action="degraded" aria-pressed="${state.degraded}"><span class="proto-row-icon proto-is-warn">${icon("warn")}</span><span class="proto-menu-copy"><strong>จำลองบริการขัดข้อง</strong></span><span class="proto-switch-state">${state.degraded ? "เปิด" : "ปิด"}</span><span class="proto-switch-track" aria-hidden="true"></span></button>
      <button class="proto-menu-item proto-menu-danger" data-proto-action="reset"><span class="proto-row-icon">${icon("undo")}</span><span class="proto-menu-copy"><strong>เริ่มข้อมูลสาธิตใหม่</strong></span></button>
      <button class="proto-menu-item" data-proto-action="about"><span class="proto-row-icon">${icon("info")}</span><span class="proto-menu-copy"><strong>เกี่ยวกับต้นแบบนี้</strong></span></button>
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
      const text = [address.tambon, address.amphoe].filter(Boolean).join(" ");
      return `<label class="proto-field">ตำบล อำเภอ<input name="accountAreaText" value="${esc(text)}" placeholder="เช่น ต.บ้านถ้ำ อ.ดอกคำใต้"></label>`;
    }
    const amphoeOptions = Object.keys(list).map((name) => `<option value="${esc(name)}" ${name === address.amphoe ? "selected" : ""}>${esc(name)}</option>`).join("");
    const tambons = list[address.amphoe] || [];
    const tambonOptions = tambons.map((name) => `<option value="${esc(name)}" ${name === address.tambon ? "selected" : ""}>${esc(name)}</option>`).join("");
    return `<label class="proto-field">อำเภอ<select name="accountAmphoe" data-proto-input="account-amphoe"><option value="">— เลือกอำเภอ —</option>${amphoeOptions}</select></label>
      <label class="proto-field">ตำบล<select name="accountTambon" ${address.amphoe ? "" : "disabled"}><option value="">${address.amphoe ? "— เลือกตำบล —" : "เลือกอำเภอก่อน"}</option>${tambonOptions}</select></label>`;
  }

  function accountBody(profile, list) {
    const address = profile.address || {};
    return `<form class="proto-account-form" data-proto-account-form novalidate>
      <div class="proto-detail-pair proto-account-line"><span>ชื่อใน LINE</span><strong>${esc(profile.lineName || "")}</strong></div>
      <div class="proto-account-names">
        <label class="proto-field">ชื่อ *<input name="accountFirstName" value="${esc(profile.firstName || "")}" autocomplete="given-name" required></label>
        <label class="proto-field">นามสกุล *<input name="accountLastName" value="${esc(profile.lastName || "")}" autocomplete="family-name" required></label>
      </div>
      <label class="proto-field">โทรศัพท์<input name="accountPhone" type="tel" inputmode="tel" value="${esc(profile.phone || "")}" autocomplete="tel"></label>
      <fieldset class="proto-account-address"><legend>ที่อยู่ (ไม่บังคับ)</legend>
        <label class="proto-field">จังหวัด<input name="accountProvince" value="พะเยา" readonly aria-readonly="true" tabindex="-1" class="proto-field-fixed"></label>
        <div class="proto-account-area" data-proto-account-area>${addressFields(address, list)}</div>
        <label class="proto-field">บ้านเลขที่ หมู่<input name="accountAddressLine" value="${esc(address.line || "")}" placeholder="เช่น 12 หมู่ 3"></label>
      </fieldset>
      <p class="proto-form-error" data-proto-account-error hidden></p>
      <p class="proto-hint">ข้อมูลสาธิต · ไม่ได้เชื่อมบัญชีจริง</p>
    </form>`;
  }

  function openAccountSheet() {
    const profile = state.profile || {};
    openOverlay("บัญชี", accountBody(profile, tambonList), { footer: `<button class="proto-button proto-button-primary proto-primary-cta" data-proto-action="account-save">บันทึก</button>` });
    if (!tambonList) loadTambonList().then((list) => {
      const area = overlay.querySelector("[data-proto-account-area]");
      if (list && area) area.innerHTML = addressFields(profile.address || {}, list);
    });
  }

  function onAccountAmphoeChange(select) {
    const area = overlay.querySelector("[data-proto-account-area]");
    if (!area || !tambonList) return;
    area.innerHTML = addressFields({ amphoe: select.value, tambon: "" }, tambonList);
    area.querySelector('[name="accountTambon"]:not([disabled])')?.focus();
  }

  function saveAccountForm() {
    const form = overlay.querySelector("[data-proto-account-form]");
    if (!form) return;
    const value = (name) => String(form.querySelector(`[name="${name}"]`)?.value || "").trim();
    const firstName = value("accountFirstName");
    const lastName = value("accountLastName");
    const error = form.querySelector("[data-proto-account-error]");
    if (!firstName || !lastName) {
      error.textContent = "กรุณากรอกชื่อและนามสกุล";
      error.hidden = false;
      form.querySelector(firstName ? '[name="accountLastName"]' : '[name="accountFirstName"]')?.focus();
      return;
    }
    const areaText = value("accountAreaText");
    const address = form.querySelector('[name="accountAmphoe"]')
      ? { line: value("accountAddressLine"), amphoe: value("accountAmphoe"), tambon: value("accountTambon") }
      : { line: value("accountAddressLine"), amphoe: "", tambon: areaText };
    state.profile = { ...state.profile, firstName, lastName, phone: value("accountPhone"), address };
    save();
    closeOverlay();
    showToast("บันทึกบัญชีแล้ว (เก็บในเครื่องนี้)");
  }

  function openAlertSettings() {
    const rows = [
      ["A1", "น้ำอาจไม่พอช่วงออกดอก"], ["A2", "ฝนน้อยกว่าปกติ 7 วันข้างหน้า"], ["A3", "ใกล้เก็บเกี่ยว"], ["A4", "เตือนงานในแปลง"], ["forecast", "พยากรณ์ฝน"],
    ].map(([id, label]) => `<label class="proto-setting-row"><span>${esc(label)}</span><input type="checkbox" name="setting-${id}" ${state.settings.alerts[id] !== false ? "checked" : ""}></label>`).join("");
    const body = `<div class="proto-settings-form">${rows}<label class="proto-setting-row"><span>ไม่เตือนช่วง 21:00–06:00</span><input type="checkbox" name="setting-quiet" ${state.settings.quietHours ? "checked" : ""}></label><label class="proto-field">ช่องทาง<select name="setting-channel"><option value="line" ${state.settings.channel === "line" ? "selected" : ""}>LINE</option><option value="app" ${state.settings.channel === "app" ? "selected" : ""}>ในแอปเท่านั้น</option></select></label><p class="proto-hint">การแจ้งเตือนในหน้านี้เป็นข้อมูลสาธิต</p></div>`;
    openOverlay("ตั้งค่าการแจ้งเตือน", body);
  }

  function renderSurvey() {
    const items = DATA.survey.items;
    const ratings = items.filter((item) => item.type === "rating");
    const summary = PARCELS.surveySummary(state.survey.answers, items);
    if (surveySummaryOpen) return `<div class="proto-survey-summary"><p class="proto-eyebrow">สรุปแบบประเมิน</p><p class="proto-survey-stat">ตอบแล้ว ${summary.answered} ข้อ</p><p class="proto-copy">ยังไม่ได้ใช้ ${summary.na} ข้อ</p><p class="proto-copy">คะแนนเฉลี่ย ${summary.average == null ? "—" : `${thaiNumber(summary.average, 1)} จาก 5`}</p><label class="proto-field">${esc(items.find((item) => item.type === "text")?.prompt || "ความเห็นเพิ่มเติม")} <span class="proto-muted">(ไม่บังคับ)</span><textarea name="survey-note" rows="3">${esc(state.survey.answers[items.find((item) => item.type === "text")?.id] || "")}</textarea></label><button class="proto-button proto-button-primary proto-primary-cta" data-proto-action="survey-submit">ส่งแบบประเมิน</button></div>`;
    const item = ratings[Math.min(surveyIndex, ratings.length - 1)];
    const selected = state.survey.answers[item.id];
    const choices = DATA.survey.levels.map((level) => `<button class="proto-survey-choice" data-proto-action="survey-answer" data-survey-value="${esc(level.value)}" aria-pressed="${String(selected) === String(level.value)}"><span class="proto-survey-number">${level.value === "na" ? "—" : level.value}</span><span>${esc(level.label)}</span></button>`).join("");
    return `<div class="proto-survey-question"><p class="proto-eyebrow">ข้อ ${surveyIndex + 1} จาก 8</p><h3>${esc(item.prompt)}</h3><div class="proto-survey-choices">${choices}</div><div class="proto-survey-nav">${surveyIndex > 0 ? `<button class="proto-button proto-button-neutral" data-proto-action="survey-prev">ย้อนกลับ</button>` : ""}<button class="proto-button proto-button-primary" data-proto-action="survey-next" ${selected === undefined ? "disabled" : ""}>ถัดไป</button></div></div>`;
  }

  function openSurvey() {
    surveyIndex = 0;
    surveySummaryOpen = Boolean(state.survey.submittedAt);
    openOverlay("แบบประเมิน", renderSurvey(), { footer: "" });
    overlay.querySelector(".proto-sheet-body")?.classList.add("proto-survey-body");
  }

  function openSourcesSheet() {
    const parcel = currentParcel();
    const commodity = marketCommodity || commodityFor(parcel);
    const statusLabel = (result) => !result ? ["กำลังโหลด", "proto-tag-pending"]
      : result.status === "live" ? ["ข้อมูลจริง", "proto-tag-ok"]
        : result.status === "cached" ? ["ข้อมูลจริง (แคช)", "proto-tag-ok"]
          : result.status === "snapshot" ? ["ข้อมูลจริง (ไฟล์ที่ดึงไว้)", "proto-tag-ok"] : ["ข้อมูลสาธิต", "proto-tag-pending"];
    const rows = [
      ["พยากรณ์ฝน 3 วัน", liveForecast(parcel), "Open-Meteo · CC BY 4.0 · ใช้ได้เฉพาะงานไม่เชิงพาณิชย์", "https://open-meteo.com/"],
      ["ฝนรายวันย้อนหลัง 2559–2568", liveHistory(parcel), "NASA POWER · กริดราว 50 กม.", "https://power.larc.nasa.gov/"],
      [`ราคา ${DATA.prices[commodity]?.label || ""}`, livePrices(commodity), "สศก. · ราคาเฉลี่ยทั้งประเทศ · CC BY-NC · เบราว์เซอร์เรียก API ตรงไม่ได้ จึงใช้ไฟล์ที่ดึงไว้", "https://catalog.oae.go.th/"],
      ["ราคารายจุดรับซื้อ", liveMarkets(commodity), commodity === "maize_feed" ? "สศก. · ราคารายวัน · CC BY-NC" : "มีเฉพาะข้าวโพดเลี้ยงสัตว์ · สินค้านี้ใช้ข้อมูลสาธิต", "https://catalog.oae.go.th/"],
      ["เกณฑ์ปฏิทินปลูก", { status: "reference" }, "กรมการข้าว · กรมวิชาการเกษตร · ค่าตั้งต้น รอผู้เชี่ยวชาญยืนยัน", "https://rkb.ricethailand.go.th/"],
    ];
    const body = `<div class="proto-source-list">${rows.map(([title, result, note, url]) => {
      const [label, className] = result?.status === "reference" ? ["เอกสารหน่วยงาน", "proto-tag-neutral"] : statusLabel(result);
      const fetched = result?.fetchedAt ? ` · ดึงข้อมูล ${esc(thaiTime(result.fetchedAt))}` : "";
      return `<div class="proto-source-row" data-proto-source-row><div class="proto-source-head"><strong>${esc(title)}</strong><span class="proto-status-pill ${className}">${label}</span></div><small>${esc(note)}${fetched}</small><a class="proto-source-link" href="${esc(url)}" target="_blank" rel="noopener">${esc(url.replace(/^https:\/\//, "").replace(/\/$/, ""))}</a></div>`;
    }).join("")}</div><p class="proto-hint">น้ำท่วมและภัยแล้งบนแผนที่ยังเป็นข้อมูลสาธิต · ต้นแบบไม่เรียก backend ของแอป</p>`;
    openOverlay("แหล่งข้อมูล", body);
  }

  function openWaterSheet() {
    const water = waterFor();
    const sourceIds = ["rain", "irrigation", "surface", "pond", "groundwater"];
    const sourceLabels = { ...waterNames, other: "อื่น ๆ" };
    const access = water.access || "unsure";
    const roles = ["เกษตรกร", "เจ้าหน้าที่เกษตร"];
    const currentRole = water.confirmedBy?.role || "เกษตรกร";
    const sourceSummary = (water.sources || []).map((key) => waterNames[key]).concat(water.other ? [water.other] : []).filter(Boolean);
    const sourceChoices = `<div class="proto-choice-list">${sourceIds.concat("other").map((key) => `<label class="proto-choice"><input type="checkbox" name="waterSource" value="${key}" ${(water.sources || []).includes(key) || (key === "other" && water.other) ? "checked" : ""}>${sourceLabels[key]}</label>`).join("")}</div><label class="proto-field">ระบุแหล่งน้ำอื่น ๆ<input name="waterOther" value="${esc(water.other || "")}" placeholder="ถ้ามี"></label>`;
    const sources = `<details class="proto-water-sources" ${sourceSummary.length ? "" : "open"}><summary><span class="proto-water-sources-label">แหล่งน้ำ ${sourceSummary.length ? "" : "* เลือกอย่างน้อย 1 อย่าง"}</span><strong>${sourceSummary.length ? esc(sourceSummary.join(" · ")) : "ยังไม่ได้บอก"}</strong><span class="proto-water-sources-edit">แก้แหล่งน้ำ</span></summary>${sourceChoices}</details>`;
    const body = `<div class="proto-form-grid proto-water-form">${sources}
      <fieldset class="proto-fieldset"><legend>1. นอกจากฝน แปลงนี้มีน้ำใช้ไหม</legend><div class="proto-choice-list">${[["yes", "มี ใช้ได้"], ["no", "ไม่มี ใช้น้ำฝนอย่างเดียว"], ["unsure", "ไม่แน่ใจ"]].map(([value, label]) => `<label class="proto-choice"><input type="radio" name="waterAccess" value="${value}" ${access === value ? "checked" : ""}>${label}</label>`).join("")}</div></fieldset>
      <div class="proto-water-when-yes"><fieldset class="proto-fieldset"><legend>2. ใช้ได้ช่วงเดือนไหน</legend><div class="proto-inline-fields"><label class="proto-field">ตั้งแต่<select name="fromMonth"><option value="">เลือกเดือน</option>${months.map((month, i) => `<option value="${i + 1}" ${Number(water.fromMonth) === i + 1 ? "selected" : ""}>${month}</option>`).join("")}</select></label><label class="proto-field">ถึง<select name="toMonth"><option value="">เลือกเดือน</option>${months.map((month, i) => `<option value="${i + 1}" ${Number(water.toMonth) === i + 1 ? "selected" : ""}>${month}</option>`).join("")}</select></label></div></fieldset>
      <label class="proto-field">3. มีรอบส่งน้ำ หรือต้องสูบน้ำไหม<textarea name="waterLimits" placeholder="เช่น ชลประทานปล่อยทุก 7 วัน, ต้องสูบจากลำห้วย">${esc(water.limits || "")}</textarea></label></div>
      <fieldset class="proto-fieldset"><legend>ใครเป็นคนบอกข้อมูลนี้</legend><div class="proto-choice-list">${roles.map((role) => `<label class="proto-choice"><input type="radio" name="confirmedByRole" value="${role}" ${currentRole === role ? "checked" : ""}>${role}</label>`).join("")}</div><label class="proto-field">ชื่อ<input name="confirmedByName" value="${esc(water.confirmedBy?.name || "")}" placeholder="เช่น ลุงสม"></label></fieldset>
      <p class="proto-hint">ตอบ “ไม่แน่ใจ” ได้ ระบบจะยังไม่สรุปว่าน้ำพอ และขึ้นว่ารอยืนยัน</p></div>`;
    openOverlay("แปลงนี้มีน้ำใช้ไหม", body, { footer: `<button class="proto-button proto-button-primary" data-proto-action="water-save">บันทึกคำตอบเรื่องน้ำ</button>` });
  }

  function openSimDateSheet() {
    const cycle = currentCycle();
    const reference = LOGIC.asDate(cycle.plan?.[cycle.plan.selected || "A"] || state.defaultPlan.A);
    const year = reference.getFullYear();
    const body = `<div class="proto-form-grid"><label class="proto-field">วันที่จำลอง<input type="date" name="simulatedDate" value="${esc(state.simulatedDate || LOGIC.dateIso(today()))}"></label><div class="proto-wrap"><button class="proto-button proto-button-neutral" data-proto-action="sim-quick" data-sim-date="${year}-06-15">กลางเดือน มิ.ย.</button><button class="proto-button proto-button-neutral" data-proto-action="sim-quick" data-sim-date="${year}-10-25">ปลาย ต.ค.</button><button class="proto-button proto-button-neutral" data-proto-action="sim-quick" data-sim-date="${year}-11-25">ปลาย พ.ย.</button></div><button class="proto-button proto-button-neutral" data-proto-action="real-date">ใช้วันที่จริง</button></div>`;
    openOverlay("วันที่จำลอง", body, { footer: `<button class="proto-button proto-button-primary" data-proto-action="sim-date-save">ใช้วันที่นี้</button>` });
  }

  function openPhotoSheet() {
    const body = `<img class="proto-photo-preview" src="${photoUrl}" alt="ภาพตัวอย่างอาการพืช"><div class="proto-form-grid"><label class="proto-field">วันที่ถ่าย<input type="date" name="photoDate" value="${LOGIC.dateIso(today())}"></label><label class="proto-field">อาการ<textarea name="photoSymptom"></textarea></label><label class="proto-field">บริเวณที่พบ<select name="photoArea"><option>กลางแปลง</option><option>ขอบแปลง</option><option>มุมใกล้แหล่งน้ำ</option><option>ทั้งแปลง</option></select></label></div>`;
    openOverlay("บันทึกอาการพืช", body, { kind: "photo", footer: `<button class="proto-button proto-button-primary" data-proto-action="photo-answer">ดูคำตอบตัวอย่าง</button>` });
  }

  function setSimulatedDate(value) {
    state.simulatedDate = value || null;
    save();
    closeOverlay();
    render();
  }

  function clearPhotoPreview() {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = null;
  }

  function scriptedAnswer(question, parcel, cycle) {
    const crop = cropFor(parcel, cycle);
    const variety = varietyFor(cycle.plan?.variety || parcel.varietyId);
    const start = cycle.plantedDate || (cycle.plan && cycle.plan[cycle.plan.selected || "A"]);
    const plan = cycle.plantedDate ? "ปลูกจริง " + thaiDate(cycle.plantedDate) : start ? "เริ่มแผน " + thaiDate(start) : "ยังไม่มีแผนปลูก";
    const water = waterFor(parcel);
    const waterStatus = !water.confirmed ? "รอยืนยัน" : water.access === "yes" ? "ยืนยันว่าเข้าถึงน้ำเสริมได้" : water.access === "no" ? "ยืนยันว่าไม่มีน้ำเสริม" : "ยังไม่แน่ใจ";
    const answer = DATA.aiScripts.answers[question];
    if (!answer) return "ต้นแบบนี้ตอบได้เฉพาะคำถามตัวอย่างด้านบน";
    return answer
      .replace(/\{crop\}/g, crop === "rice" ? "ข้าว" : "ข้าวโพดเลี้ยงสัตว์")
      .replace(/\{variety\}/g, variety.name)
      .replace(/\{plan\}/g, plan)
      .replace(/\{water\}/g, waterStatus);
  }

  function resetPrototype() {
    LOGIC.resetState(storage);
    LIVE?.clearCache();
    window.history.replaceState(null, "", `${window.location.pathname}#map`);
    window.location.reload();
  }

  function estimateMatchesDefaults(estimate, defaults) {
    if (!estimate || !defaults) return false;
    const fields = ["areaRai", "yieldKgPerRai", "priceBahtPerTon"];
    return fields.every((field) => Number(estimate[field]) === defaults[field])
      && Object.keys(defaults.costs).every((key) => Number(estimate.costs?.[key]) === defaults.costs[key] || Number(estimate.costs?.[key]) === Math.round(defaults.costs[key]));
  }

  function defaultEstimate(parcel = currentParcel(), cycle = currentCycle(parcel)) {
    const commodity = commodityFor(parcel, cycle);
    const defaults = roundedEstimateDefaults({ ...parcel, crop: cropFor(parcel, cycle), commodityId: commodity });
    const prices = livePrices(commodity);
    if (isReal(prices) && prices.data?.weekly?.value) defaults.priceBahtPerTon = Math.round(prices.data.weekly.value);
    return defaults;
  }

  function roundedEstimateDefaults(parcel) {
    const defaults = LOGIC.estimateDefaults(parcel, DATA);
    return { ...defaults, costs: Object.fromEntries(Object.entries(defaults.costs).map(([key, value]) => [key, Math.round(value)])) };
  }

  function applyRoundedDefaultCosts() {
    for (const parcel of DATA.parcels) {
      const cycle = state.parcels?.[parcel.id]?.cycle;
      if (!cycle?.estimate) continue;
      const crop = cycle.plan?.crop || parcel.crop;
      const commodityId = crop === "maize" ? "maize_feed" : parcel.commodityId;
      const defaults = LOGIC.estimateDefaults({ ...parcel, crop, commodityId }, DATA);
      if (estimateMatchesDefaults(cycle.estimate, defaults)) {
        cycle.estimate = roundedEstimateDefaults({ ...parcel, crop, commodityId });
      }
    }
  }

  function handleAction(button) {
    const action = button.dataset.protoAction;
    const cycle = currentCycle();
    const parcel = currentParcel();
    if (action === "close-overlay" || action === "close-sheet") {
      if (closeGuard && closeGuard() === false) return;
      const refresh = settingsNeedRefresh;
      settingsNeedRefresh = false;
      closeOverlay();
      if (refresh) render();
      return;
    }
    if (action === "menu") return openMenu();
    if (action === "account") return openAccountSheet();
    if (action === "alert-settings") return openAlertSettings();
    if (action === "survey") return openSurvey();
    if (action === "survey-answer") {
      const item = DATA.survey.items.filter((entry) => entry.type === "rating")[surveyIndex];
      if (!item) return;
      state.survey.answers[item.id] = button.dataset.surveyValue === "na" ? "na" : Number(button.dataset.surveyValue);
      save();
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
      if (item && state.survey.answers[item.id] === undefined) return showToast("เลือกคำตอบก่อนดำเนินการต่อ");
      if (surveyIndex >= ratings.length - 1) surveySummaryOpen = true;
      else surveyIndex += 1;
      overlay.querySelector(".proto-sheet-body").innerHTML = renderSurvey();
      return;
    }
    if (action === "survey-submit") {
      if (!PARCELS.surveyComplete(state.survey.answers, DATA.survey.items)) return showToast("ตอบแบบประเมินให้ครบก่อนส่ง");
      const noteId = DATA.survey.items.find((item) => item.type === "text")?.id;
      const note = overlay.querySelector('[name="survey-note"]')?.value.trim();
      if (noteId && note) state.survey.answers[noteId] = note;
      state.survey.submittedAt = LOGIC.dateIso(today());
      save(); closeOverlay(); showToast("ส่งแบบประเมิน (ต้นแบบ — ยังไม่ส่งจริง)"); return;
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
      save();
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
      showToast("กำลังโหลดข้อมูลจริงใหม่");
      return;
    }
    if (action === "about") return openOverlay("เกี่ยวกับต้นแบบนี้", `<p class="proto-copy">นี่คือต้นแบบที่ใช้ข้อมูลจริงบางส่วนจากแหล่งสาธารณะ (ฝน ราคา ชั้นแผนที่) ร่วมกับข้อมูลสาธิต กติกายังไม่ผ่านผู้เชี่ยวชาญ หน้านี้ส่งเพียงพิกัดแปลงตัวอย่างและชื่อสินค้าไปยังแหล่งข้อมูลสาธารณะ ไม่ส่งข้อมูลส่วนตัวและไม่บันทึกขึ้นเซิร์ฟเวอร์</p><ul class="proto-about-list"><li>การเปลี่ยนแปลงเก็บไว้ในเครื่องนี้</li><li>ข้อมูลราคา แผนปลูก และคำตอบ AI เป็นตัวอย่าง</li><li>ปุ่มส่งต่อและการแจ้งเตือนไม่ได้ส่งจริง</li></ul>`);
    if (action === "reset") return openOverlay("เริ่มข้อมูลสาธิตใหม่?", `<p class="proto-copy">ล้างการเปลี่ยนแปลงและกลับไปใช้ข้อมูลตัวอย่างเริ่มต้นในเครื่องนี้</p>`, { kind: "dialog", footer: `<button class="proto-button proto-button-neutral" data-proto-action="close-overlay">ยกเลิก</button><button class="proto-button proto-button-danger" data-proto-action="reset-confirm">เริ่มใหม่</button>` });
    if (action === "reset-confirm") return resetPrototype();
    if (action === "market-price") { marketMode = "price"; render(); return; }
    if (action === "market-calc") { marketMode = "profit"; marketParcelId = currentParcel().id; render(); return; }
    if (action === "market-point") { setMarketSelection(button); return; }
    if (action === "ai-confirm") {
      cycle.aiContextConfirmed = true;
      save();
      render();
      showToast("ยืนยันบริบทแล้ว · คำตอบเป็นสคริปต์ตัวอย่าง");
      return;
    }
    if (action === "ai-send") {
      if (!cycle.aiContextConfirmed) return showToast("กรุณายืนยันบริบทก่อน");
      const input = app.querySelector(".proto-ai-input");
      const text = input?.value.trim();
      if (!text) return showToast("พิมพ์คำถามก่อนส่ง");
      chatMessages.push({ user: true, text }, { text: "ต้นแบบนี้ตอบได้เฉพาะคำถามตัวอย่างด้านบน", confidence: "คำตอบสคริปต์ · เกณฑ์สาธิต v0.1" });
      render();
      return;
    }
    if (action === "photo-answer") {
      const symptom = overlay.querySelector('[name="photoSymptom"]')?.value || "อาการที่บันทึก";
      chatMessages.push({ text: `บันทึกตัวอย่างอาการแล้ว (${symptom}) · ควรสอบถามผู้เชี่ยวชาญ`, confidence: "คำตอบสคริปต์ · เกณฑ์สาธิต v0.1", sources: DATA.aiScripts.sources });
      closeOverlay();
      render();
      return;
    }
    if (action === "forward-officer") return showToast("ต้นแบบ — ยังไม่ส่งจริง");
  }

  function saveWaterForm() {
    const form = overlay;
    const selected = Array.from(form.querySelectorAll('input[name="waterSource"]:checked')).map((input) => input.value);
    const other = form.querySelector('[name="waterOther"]')?.value.trim() || "";
    const access = form.querySelector('input[name="waterAccess"]:checked')?.value || "unsure";
    const from = form.querySelector('[name="fromMonth"]')?.value;
    const to = form.querySelector('[name="toMonth"]')?.value;
    if (!selected.length) {
      const box = form.querySelector("details.proto-water-sources");
      if (box) { box.open = true; box.classList.add("proto-needs-answer"); box.scrollIntoView({ block: "start", behavior: "smooth" }); }
      return showToast("เลือกแหล่งน้ำอย่างน้อย 1 อย่าง ในกรอบสีแดงด้านบน");
    }
    if (access === "yes" && (!from || !to)) return showToast("เลือกเดือนที่ใช้น้ำได้ (ข้อ 2)");
    const selectedOther = selected.includes("other");
    if (selectedOther && !other) return showToast("ระบุแหล่งน้ำอื่น ๆ");
    const water = waterFor();
    water.sources = selected.filter((key) => key !== "other");
    water.other = other;
    water.access = access;
    water.fromMonth = from ? Number(from) : null;
    water.toMonth = to ? Number(to) : null;
    water.limits = form.querySelector('[name="waterLimits"]')?.value.trim() || "";
    water.confirmed = access !== "unsure";
    water.confirmedBy = { role: form.querySelector('input[name="confirmedByRole"]:checked')?.value || "เกษตรกร", name: form.querySelector('[name="confirmedByName"]')?.value.trim() || "ผู้ใช้ตัวอย่าง" };
    water.confirmedAt = LOGIC.dateIso(today());
    save();
    closeOverlay();
    render();
    showToast(water.confirmed ? "บันทึกคำตอบเรื่องน้ำแล้ว (เก็บในเครื่องนี้)" : "บันทึกแล้ว ยังรอยืนยันเรื่องน้ำ");
  }

  function updateEstimate(target) {
    const parcel = allParcels().find((item) => item.id === marketParcelId) || currentParcel();
    const estimate = currentCycle(parcel).estimate;
    if (target.name.startsWith("cost-")) {
      const key = target.name.slice(5);
      estimate.costs[key] = target.value === "" ? 0 : Number(target.value);
    } else if (["areaRai", "yieldKgPerRai", "priceBahtPerTon"].includes(target.name)) {
      estimate[target.name] = target.value === "" ? 0 : Number(target.value);
      if (target.name === "areaRai") marketTouched.add(`${parcel.id}:areaRai`);
    } else return;
    save();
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
        route = { tab: "plan", parcelId: state.selectedParcelId, draw: false };
        window.history.replaceState(null, "", `${window.location.pathname}#plan/${encodeURIComponent(state.selectedParcelId)}`);
      }
      marketCommodity = null;
      chatMessages = [];
      closeOverlay();
      save();
      render();
      return;
    }
    const question = event.target.closest("[data-proto-question]");
    if (question && !question.disabled) {
      const text = question.dataset.protoQuestion;
      const answer = scriptedAnswer(text, currentParcel(), currentCycle());
      chatMessages.push({ user: true, text }, { text: `${answer} · ข้อมูลนี้อ้างอิงบริบทแปลงที่เลือก`, confidence: DATA.aiScripts.confidence, sources: DATA.aiScripts.sources });
      render();
      return;
    }
    const action = event.target.closest("[data-proto-action]");
    if (!action) {
      if (event.target === overlay) closeOverlay();
      return;
    }
    event.preventDefault();
    if (action.dataset.protoAction === "water-save") return saveWaterForm();
    if (action.dataset.protoAction === "account-save") return saveAccountForm();
    handleAction(action);
  });

  document.addEventListener("change", (event) => {
    const target = event.target;
    if (target.matches('[data-proto-input="account-amphoe"]')) { onAccountAmphoeChange(target); return; }
    if (target.matches('[data-proto-input="market-parcel"]')) {
      const previousParcel = allParcels().find((item) => item.id === marketParcelId) || currentParcel();
      const previousEstimate = currentCycle(previousParcel).estimate;
      const defaults = roundedEstimateDefaults({ ...previousParcel, commodityId: commodityFor(previousParcel) });
      const untouched = !marketTouched.has(`${previousParcel.id}:areaRai`) && estimateMatchesDefaults(previousEstimate, defaults);
      marketParcelId = target.value;
      const nextParcel = allParcels().find((item) => item.id === marketParcelId) || currentParcel();
      marketCommodity = commodityFor(nextParcel);
      if (untouched) currentCycle(nextParcel).estimate.areaRai = Number(nextParcel.areaRai || Number(nextParcel.areaM2 || 0) / 1600);
      render(); return;
    }
    if (target.matches('[data-proto-input="market-crop"]')) {
      const parcel = allParcels().find((item) => item.id === marketParcelId) || currentParcel();
      marketTouched.add(`${parcel.id}:crop`);
      marketCropByParcel[parcel.id] = target.value;
      marketCommodity = target.value === "maize" ? "maize_feed" : parcel.commodityId || "rice_jasmine";
      render(); return;
    }
    if (target.matches('[data-proto-input="market-commodity"]')) { marketCommodity = target.value; marketSelectedIndex = 11; render(); return; }
    if (/^setting-A[1-4]$|^setting-forecast$/.test(target.name)) {
      state.settings.alerts[target.name.replace("setting-", "")] = target.checked;
      settingsNeedRefresh = true; save(); return;
    }
    if (target.name === "setting-quiet") { state.settings.quietHours = target.checked; save(); return; }
    if (target.name === "setting-channel") { state.settings.channel = target.value; save(); return; }
    if (target.matches(".proto-photo-input")) {
      const file = target.files?.[0];
      if (!file) return;
      clearPhotoPreview();
      photoUrl = URL.createObjectURL(file);
      openPhotoSheet();
    }
  });

  document.addEventListener("input", (event) => {
    const target = event.target;
    if (target.name === "survey-note") { const id = DATA.survey.items.find((item) => item.type === "text")?.id; if (id) state.survey.answers[id] = target.value; save(); return; }
    if (target.closest(".proto-profit-form, .proto-profit-fields")) updateEstimate(target);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !overlay.hidden) {
      if (closeGuard && closeGuard() === false) return;
      closeOverlay();
    }
  });

  document.addEventListener("focusin", (event) => {
    const chartPoint = event.target.closest?.('[data-proto-action="market-point"]');
    if (chartPoint) setMarketSelection(chartPoint);
  });

  window.addEventListener("hashchange", () => go(window.location.hash));

  route = routeInfo();
  if (route.unknownParcel) {
    window.history.replaceState(null, "", `${window.location.pathname}#plan`);
    route = { tab: "plan", draw: false };
  }
  state.tab = route.tab;
  if (route.parcelId) state.selectedParcelId = route.parcelId;
  if (route.invalid) window.history.replaceState(null, "", `${window.location.pathname}#map`);
  save();
  document.documentElement.classList.remove("proto-locked");
  render();
  if (route.unknownParcel) showToast("ไม่พบแปลงนี้");
  if (route.invalid) showToast("ไม่พบหน้านี้");
})();



