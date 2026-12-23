// Shows one water point of a result on the map. The result folds into a bar at the bottom and keeps its place.
(function (window) {
  const document = window.document;
  const ACTIVE_CLASS = "result-map-view";
  let active = null;

  function element(tagName, className, text) {
    const node = document.createElement(tagName);
    node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function openNavigation(event, url) {
    if (!window.MapLiffMode?.isInClient?.() || !window.liff?.openWindow) return;
    event.preventDefault();
    window.liff.openWindow({ url, external: true });
  }

  function createBar(target) {
    const { navigationUrl, withIcon } = window.MapPointSummary;
    const bar = element("section", "result-map-bar");
    bar.setAttribute("aria-label", "จุดบนแผนที่");
    const url = navigationUrl(target.lat, target.lng);
    const navigate = withIcon(element("a", "panel-button secondary"), "navigate", "นำทาง");
    navigate.href = url;
    navigate.target = "_blank";
    navigate.rel = "noopener noreferrer";
    navigate.setAttribute("aria-label", `นำทางไป${target.title}`);
    navigate.addEventListener("click", (event) => openNavigation(event, url));
    const back = element("button", "panel-button", "กลับไปดูผล");
    back.type = "button";
    back.addEventListener("click", () => hide({ restore: true }));
    const actions = element("div", "result-map-bar-actions");
    actions.append(navigate, back);
    bar.append(element("h3", "", target.title), element("p", "", target.note), actions);
    return { bar, back };
  }

  function createMarker(target, map) {
    const label = window.MapPointSummary.withIcon(element("span", "result-map-marker-label"), target.kind, target.label);
    const body = element("div", "result-map-marker-body");
    body.append(element("span", "result-map-marker-dot"), label);
    return window.L.marker([target.lat, target.lng], {
      icon: window.L.divIcon({ className: "result-map-marker", html: body, iconSize: [0, 0] }),
      interactive: false,
      keyboard: false,
      zIndexOffset: 1000,
    }).addTo(map);
  }

  function show(target, origin) {
    const map = window.appMap;
    if (!map) return;
    hide();
    const { bar, back } = createBar(target);
    active = { map, bar, center: map.getCenter(), zoom: map.getZoom(), focus: document.activeElement, marker: createMarker(target, map) };
    document.body.append(bar);
    document.body.classList.add(ACTIVE_CLASS);
    const covered = Math.max(0, map.getContainer().getBoundingClientRect().bottom - bar.getBoundingClientRect().top);
    map.fitBounds([[origin.latitude, origin.longitude], [target.lat, target.lng]], {
      // Clear of the buttons on the left, the label above a point and the bar below.
      paddingTopLeft: [72, 72], paddingBottomRight: [48, covered + 32], maxZoom: 17, animate: false,
    });
    back.focus({ preventScroll: true });
  }

  function hide({ restore = false } = {}) {
    if (!active) return;
    const { map, bar, center, zoom, focus, marker } = active;
    active = null;
    marker.remove();
    bar.remove();
    document.body.classList.remove(ACTIVE_CLASS);
    if (!restore) return;
    map.setView(center, zoom, { animate: false });
    if (focus?.isConnected) focus.focus({ preventScroll: true });
  }

  window.MapResultView = { show, hide, isActive: () => Boolean(active) };
})(window);
