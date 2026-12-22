// Explore mode: aim the centre mark, press once, read the cards. Nothing is fetched while the map moves.
(function (window) {
  const document = window.document;
  const MIN_ZOOM = 13;
  const STALE_DISTANCE_PX = 12;
  const TEXT = {
    enter: "สำรวจ",
    look: "ดูข้อมูลจุดนี้",
    zoomIn: "ซูมเข้าอีกนิด",
    back: "กลับไปจุดที่เลือก",
    exit: "ออก",
    title: "ข้อมูลจุดนี้",
    staleTitle: "ข้อมูลของจุดก่อนหน้า",
    retry: "ลองอีกครั้ง",
    outside: "จุดนี้อยู่นอกพื้นที่ข้อมูลจังหวัดพะเยา",
    showOnMap: "ดูบนแผนที่",
    navigate: "นำทางด้วย Google Maps",
    source: "ที่มา",
  };
  const MARKERS = {
    origin: { icon: "pin", label: "จุดที่เลือก" },
    reservoir: { icon: "reservoir", label: "อ่างเก็บน้ำ" },
    water: { icon: "water", label: "แหล่งน้ำ" },
  };
  // Forms, sheets and results that belong to another flow.
  const SURFACE_SELECTOR = [
    ".parcel-sheet-backdrop:not([hidden])",
    ".parcel-modal-backdrop:not([hidden])",
    ".parcel-outbox-backdrop:not([hidden])",
    ".temporary-parcel-panel:not([hidden])",
    ".result-panel.is-open",
    ".location-panel.is-mobile-open",
    ".parcel-photo-viewer",
    ".swal2-container",
    "dialog[open]",
  ].join(",");
  // A GPS search, point check or saved parcel in progress would answer into the locked map.
  const BUSY_SELECTOR = [
    "body.mobile-layer-drawer-open",
    "#mobile-location-launcher[aria-busy='true']",
    "#mobile-point-confirm[aria-busy='true']",
    "#saved-parcel-selection-status .saved-parcel-selection-spinner",
  ].join(",");
  const FETCHERS = { report: "getLocationReport", nearby: "getExploreNearby" };

  let map = null;
  let canEnter = () => true;
  let onChange = () => {};
  let enterButton = null;
  let session = null;

  function element(tagName, className, text) {
    const node = document.createElement(tagName);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    if (tagName === "button") node.type = "button";
    return node;
  }

  function button(className, icon, text, onClick) {
    const node = element("button", className);
    window.MapExploreIcons.setLabel(node, icon, text);
    node.addEventListener("click", onClick);
    return node;
  }

  function isActive() {
    return Boolean(session);
  }

  // ---- Buttons and panel -------------------------------------------------

  function syncPrimary() {
    const state = session.target ? "back" : map.getZoom() < MIN_ZOOM ? "zoomIn" : "look";
    if (state === session.primaryState) return;
    session.primaryState = state;
    session.ui.primary.disabled = state === "zoomIn";
    window.MapUiIcons.setLabel(session.ui.primary, { back: "undo", zoomIn: "zoom", look: "info" }[state], TEXT[state]);
  }

  function setFolded(folded) {
    const { dock, cards, summary, fold } = session.ui;
    dock.classList.toggle("is-folded", folded);
    cards.hidden = folded;
    summary.hidden = !folded;
    fold.setAttribute("aria-expanded", String(!folded));
    fold.setAttribute("aria-label", folded ? "ขยายข้อมูล" : "ย่อข้อมูล");
    window.MapUiIcons.setChevron(fold, folded);
    session.folded = folded;
    session.ui.heading.hidden = folded;
  }

  function syncTitle() {
    if (!session.point) return;
    if (!session.target) {
      const center = map.getSize();
      const frozen = map.latLngToContainerPoint(session.point);
      session.stale = Math.hypot(frozen.x - center.x / 2, frozen.y - center.y / 2) > STALE_DISTANCE_PX;
    }
    const title = session.stale ? TEXT.staleTitle : TEXT.title;
    if (session.ui.title.textContent === title) return;
    session.ui.title.textContent = title;
    session.ui.dock.classList.toggle("is-stale", session.stale);
    syncSummary();
  }

  function syncSummary() {
    const { summary } = session.ui;
    summary.textContent = session.stale ? `${TEXT.staleTitle} · ${session.summary}` : session.summary;
  }

  function createCard(card) {
    const node = element("article", `explore-card is-${card.state}`);
    node.setAttribute("data-card", card.id);
    const title = window.MapExploreIcons.setLabel(element("h3"), card.id, card.title);
    node.append(title, element("p", "explore-card-value", card.value));
    card.lines.forEach((line) => node.append(element("p", null, line)));
    if (card.state !== "loading") node.append(element("p", "explore-card-source", `${TEXT.source}: ${card.source}`));
    if (card.point) {
      const pin = button("panel-button secondary explore-pin", "pin", TEXT.showOnMap, () => {
        if (session?.target === card.id) hideTarget();
        else if (session) showTarget(card);
      });
      pin.setAttribute("aria-label", `${TEXT.showOnMap}: ${card.point.title}`);
      session.pins.set(card.id, pin);
      node.append(pin);
    }
    return node;
  }

  function syncPins() {
    session.pins.forEach((pin, id) => pin.setAttribute("aria-pressed", String(session.target === id)));
  }

  function render() {
    const { panel, cards, dock, place, retry } = session.ui;
    const view = window.MapExploreModel.buildView(session.groups);
    const scrollTop = cards.scrollTop;
    session.failedGroups = view.failedGroups;
    session.summary = view.outside ? TEXT.outside : view.summary;
    session.pins.clear();
    panel.hidden = false;
    dock.classList.add("has-panel");
    place.hidden = view.outside || session.groups.report.state !== "ok";
    place.textContent = view.place;
    retry.hidden = view.failedGroups.length === 0;
    cards.replaceChildren(...(view.outside
      ? [element("p", "explore-outside", TEXT.outside)]
      : view.cards.map(createCard)));
    cards.scrollTop = scrollTop;
    syncPins();
    syncSummary();
  }

  // ---- Requests ----------------------------------------------------------

  function load(names) {
    const current = session;
    const { controller, point } = current;
    names.forEach((name) => { current.groups[name] = { state: "loading" }; });
    render();
    names.forEach(async (name) => {
      let result;
      try {
        const data = await window.MapApi[FETCHERS[name]](point.lat, point.lng, { signal: controller.signal });
        result = data?.success === false ? { state: "failed" } : { state: "ok", data };
      } catch {
        result = { state: "failed" };
      }
      // Only the latest press of the mode that is still open may fill the panel.
      if (session !== current || current.controller !== controller) return;
      current.groups[name] = result;
      render();
    });
  }

  function look() {
    const center = map.getCenter();
    session.controller?.abort();
    session.controller = new window.AbortController();
    session.point = { lat: Number(center.lat.toFixed(6)), lng: Number(center.lng.toFixed(6)) };
    session.groups = {};
    session.ui.cards.scrollTop = 0;
    setFolded(false);
    load(Object.keys(FETCHERS));
    syncTitle();
  }

  // ---- One point on the map ----------------------------------------------

  function openNavigation(url) {
    if (window.MapLiffMode?.isInClient?.() && window.liff?.openWindow) {
      window.liff.openWindow({ url, external: true });
      return;
    }
    window.open(url, "_blank", "noopener");
  }

  function createPopup(point) {
    const content = element("div", "explore-popup-content");
    content.append(element("h3", null, point.title));
    point.lines.forEach((line) => content.append(element("p", null, line)));
    const url = window.MapExploreModel.navigationUrl(point.lat, point.lng);
    if (url) {
      const link = window.MapExploreIcons.setLabel(element("a", "panel-button explore-navigate"), "navigate", TEXT.navigate);
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener";
      link.addEventListener("click", (event) => {
        event.preventDefault();
        openNavigation(url);
      });
      content.append(link);
    }
    return content;
  }

  function addMarker(kind, point, isAbove) {
    const { icon, label } = MARKERS[kind];
    const pill = element("span", "explore-marker-label");
    window.MapExploreIcons.setLabel(pill, icon, label);
    const html = element("div", "explore-marker-body");
    html.append(element("span", "explore-marker-dot"), pill);
    const marker = window.L.marker([point.lat, point.lng], {
      icon: window.L.divIcon({
        className: `explore-marker explore-marker-${kind} ${isAbove ? "is-above" : "is-below"}`,
        html,
        iconSize: [0, 0],
        // Leaflet adds 7 px; the tip then ends just outside the label.
        popupAnchor: [0, isAbove ? -65 : -17],
      }),
      interactive: kind !== "origin",
      keyboard: kind !== "origin",
      zIndexOffset: 1000,
    }).addTo(map);
    session.markers.push(marker);
    return marker;
  }

  function removeMarkers() {
    session.markers.forEach((marker) => marker.remove());
    session.markers = [];
  }

  function showTarget(card) {
    const { point } = card;
    if (!session.target) session.savedView = { center: map.getCenter(), zoom: map.getZoom() };
    removeMarkers();
    session.target = card.id;
    setFolded(true);
    syncPins();
    syncPrimary();
    document.body.classList.add("explore-target-shown");
    // The northern label sits above its point and the southern one below, so close points stay readable.
    const isAbove = point.lat >= session.point.lat;
    addMarker("origin", session.point, !isAbove);
    const marker = addMarker(point.kind, point, isAbove);
    marker.getElement()?.setAttribute("aria-label", point.title);
    const covered = Math.max(0, map.getContainer().getBoundingClientRect().bottom - session.ui.dock.getBoundingClientRect().top);
    marker.bindPopup(createPopup(point), {
      className: "explore-popup",
      minWidth: 200,
      maxWidth: 240,
      // Clear of the zoom and layer buttons on the left and the panel below.
      autoPanPaddingTopLeft: [72, 16],
      autoPanPaddingBottomRight: [16, covered + 16],
    });
    map.fitBounds([[session.point.lat, session.point.lng], [point.lat, point.lng]], {
      paddingTopLeft: [72, 72],
      paddingBottomRight: [72, covered + 56],
      maxZoom: 16,
      animate: false,
    });
  }

  function hideTarget() {
    if (!session.target) return;
    removeMarkers();
    document.body.classList.remove("explore-target-shown");
    const { center, zoom } = session.savedView;
    map.setView(center, zoom, { animate: false });
    session.target = null;
    session.savedView = null;
    syncPins();
    syncPrimary();
    syncTitle();
  }

  // ---- Entering and leaving ----------------------------------------------

  function createUi() {
    const reticle = element("div", "explore-reticle");
    reticle.setAttribute("aria-hidden", "true");
    const dock = element("section", "explore-dock");
    dock.setAttribute("aria-label", TEXT.enter);

    const actions = element("div", "explore-actions");
    const primary = element("button", "panel-button explore-primary");
    primary.addEventListener("click", () => (session.target ? hideTarget() : look()));
    const exitButton = button("panel-button secondary explore-exit", "close", TEXT.exit, () => {
      exit();
      enterButton.focus({ preventScroll: true });
    });
    const fold = element("button", "panel-icon-action explore-fold");
    fold.addEventListener("click", () => setFolded(!session.folded));
    actions.append(primary, exitButton, fold);

    const panel = element("div", "explore-panel");
    panel.hidden = true;
    const heading = element("div", "explore-heading");
    const titles = element("div", "explore-titles");
    const title = element("h2", null, TEXT.title);
    title.setAttribute("aria-live", "polite");
    const place = element("p", "explore-place");
    titles.append(title, place);
    const retry = button("panel-button secondary explore-retry", "redo", TEXT.retry, () => load(session.failedGroups));
    retry.hidden = true;
    heading.append(titles, retry);
    const summary = element("p", "explore-summary");
    const cards = element("div", "explore-cards");
    panel.append(heading, summary, cards);
    dock.append(actions, panel);
    return { reticle, dock, primary, fold, panel, heading, title, place, retry, summary, cards };
  }

  function findOpenPopup() {
    let popup = null;
    map.eachLayer((layer) => { if (layer instanceof window.L.Popup) popup = layer; });
    return popup;
  }

  // A map tap during the mode closes the normal popup; put it back without moving the map.
  function reopenPopup(popup) {
    if (!popup || map.hasLayer(popup)) return;
    if (popup._source && !map.hasLayer(popup._source)) return;
    const { autoPan } = popup.options;
    popup.options.autoPan = false;
    popup.openOn(map);
    popup.options.autoPan = autoPan;
  }

  function enter() {
    if (session || !isEnterAllowed()) return;
    session = {
      ui: createUi(), pins: new Map(), markers: [], groups: {}, failedGroups: [], summary: "",
      point: null, controller: null, target: null, savedView: null, stale: false, folded: false,
      primaryState: null, popup: findOpenPopup(),
    };
    map.getContainer().append(session.ui.reticle);
    document.body.append(session.ui.dock);
    document.body.classList.add("explore-active");
    setFolded(false);
    syncPrimary();
    map.on("move", syncTitle);
    map.on("zoomend", syncPrimary);
    enterButton.hidden = true;
    onChange(true);
    session?.ui.primary.focus({ preventScroll: true });
  }

  function exit() {
    if (!session) return;
    const { controller, ui, popup } = session;
    controller?.abort();
    map.off("move", syncTitle);
    map.off("zoomend", syncPrimary);
    hideTarget();
    ui.reticle.remove();
    ui.dock.remove();
    document.body.classList.remove("explore-active");
    session = null;
    reopenPopup(popup);
    sync();
    onChange(false);
  }

  function isEnterAllowed() {
    return canEnter() && !document.querySelector(SURFACE_SELECTOR) && !document.querySelector(BUSY_SELECTOR);
  }

  function sync() {
    if (!map) return;
    if (session) {
      if (document.querySelector(SURFACE_SELECTOR)) exit();
      return;
    }
    enterButton.hidden = !isEnterAllowed();
  }

  // Sheets are opened by several files. Watch the page's top-level parts, not the map tiles.
  function watchSurfaces() {
    if (!window.MutationObserver) return;
    const container = map.getContainer();
    const attributeFilter = ["class", "hidden", "open", "aria-busy"];
    const observer = new window.MutationObserver((records) => {
      records.forEach((record) => record.addedNodes.forEach(watch));
      sync();
    });
    function watch(node) {
      if (node.id === "saved-parcel-selection-status") {
        observer.observe(node, { childList: true });
        return;
      }
      if (node.nodeType !== 1 || node === container || node.parentElement !== document.body) return;
      if (node.classList.contains("explore-dock")) return;
      const isPanelHost = ["app-sidebar", "mobile-point-actions"].includes(node.id);
      observer.observe(node, { attributes: true, attributeFilter, childList: isPanelHost, subtree: isPanelHost });
    }
    observer.observe(document.body, { childList: true, attributes: true, attributeFilter: ["class"] });
    [...document.body.children].forEach(watch);
    // The saved parcel message is added straight to the map container.
    observer.observe(container, { childList: true });
    const temporaryPanel = document.getElementById("temporary-parcel-panel");
    if (temporaryPanel) observer.observe(temporaryPanel, { attributes: true, attributeFilter });
  }

  function mount(options) {
    map = options.map;
    canEnter = options.canEnter;
    onChange = options.onChange;
    const control = window.L.control({ position: "topleft" });
    control.onAdd = () => {
      const container = element("div", "explore-control");
      enterButton = button("explore-enter", "explore", TEXT.enter, enter);
      container.append(enterButton);
      window.L.DomEvent.disableClickPropagation(container);
      return container;
    };
    control.addTo(map);
    watchSurfaces();
    sync();
  }

  window.MapExploreMode = { mount, isActive, sync, exit };
})(window);
