(function (root) {
  "use strict";

  function createDebounce(fn, delay = 300) {
    let timer;
    let args;
    function cancel() {
      root.clearTimeout(timer);
      timer = undefined;
      args = undefined;
    }
    function now(...values) {
      const pending = values.length ? values : args || [];
      cancel();
      return fn(...pending);
    }
    function debounced(...values) {
      cancel();
      args = values;
      timer = root.setTimeout(() => now(), delay);
    }
    debounced.cancel = cancel;
    debounced.now = now;
    return debounced;
  }

  function compareLabel(today, yesterday) {
    const difference = Number(today || 0) - Number(yesterday || 0);
    return difference > 0 ? `+${difference}` : String(difference);
  }

  const CROP_LABELS = Object.freeze({ rice: "ข้าว", maize: "ข้าวโพด" });
  function cropLabel(value, empty = "—") {
    return Object.hasOwn(CROP_LABELS, value) ? CROP_LABELS[value] : value || empty;
  }

  function shortDate(value) {
    return new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));
  }

  const dailyCountLabels = {
    id: "dailyCountLabels",
    afterDatasetsDraw(chart) {
      const { ctx, chartArea } = chart;
      ctx.save();
      ctx.fillStyle = "#374151";
      ctx.font = '600 11px Sarabun, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      chart.getDatasetMeta(0).data.forEach((bar, index) => {
        const count = chart.data.datasets[0].data[index];
        if (count > 0) ctx.fillText(String(count), bar.x, Math.max(chartArea.top, bar.y) - 2);
      });
      ctx.restore();
    },
  };
  const CROP_COLORS = new Map([["rice", "#16a34a"], ["maize", "#f59e0b"]]);
  const OTHER_CROP_COLORS = ["#2563eb", "#9333ea", "#dc2626", "#0891b2", "#db2777", "#92400e"];
  // A crop keeps the first colour it gets, so filtering never recolours the chart.
  function cropColor(value) {
    if (!value) return "#94a3b8";
    if (!CROP_COLORS.has(value)) {
      CROP_COLORS.set(value, OTHER_CROP_COLORS[(CROP_COLORS.size - 2) % OTHER_CROP_COLORS.length]);
    }
    return CROP_COLORS.get(value);
  }

  function create(options) {
    const { api, onSelect = () => {}, onDetails = () => {}, onError = () => {}, onSummary = () => {},
      fillPopup = async () => {} } = options;
    const doc = root.document;
    const find = (selector) => doc.querySelector(selector);
    const text = (tag, value, className) => {
      const node = doc.createElement(tag);
      node.textContent = String(value ?? "");
      if (className) node.className = className;
      return node;
    };
    let filters = {};
    let days = 7;
    let selected = null;
    let map = null;
    let cluster = null;
    let outlines = null;
    let points = new Map();
    let markers = new Map();
    let charts = {};
    let summaryRequest;
    let pointsRequest;
    let outlineRequest;
    let destroyed = false;
    let selectionFly = false;
    let activePopup = null;
    let cancelArrival = () => {};

    function report(error, controller) {
      if (!destroyed && !controller.signal.aborted && error?.name !== "AbortError") onError(error);
    }
    function updateText(selector, value) {
      const node = find(selector);
      if (node) node.textContent = String(value ?? "—");
    }
    // Chart.js draws its tooltip inside the canvas, which is too small here and clips it.
    let chartTip = null;
    function hideChartTip() { if (chartTip) chartTip.hidden = true; }
    function showChartTip({ chart, tooltip }) {
      if (!tooltip.opacity) { hideChartTip(); return; }
      if (!chartTip) {
        chartTip = text("div", "", "admin-chart-tooltip");
        chartTip.setAttribute("aria-hidden", "true");
        doc.body.append(chartTip);
        root.addEventListener("scroll", hideChartTip, { capture: true, passive: true });
      }
      chartTip.textContent = tooltip.body.flatMap(({ lines }) => lines).join(" ");
      chartTip.hidden = false;
      const canvas = chart.canvas.getBoundingClientRect();
      const { width, height } = chartTip.getBoundingClientRect();
      const left = canvas.left + tooltip.caretX - width / 2;
      const top = canvas.top + tooltip.caretY - height - 10;
      chartTip.style.left = `${Math.max(8, Math.min(left, doc.documentElement.clientWidth - width - 8))}px`;
      chartTip.style.top = `${Math.max(8, top)}px`;
    }
    function tooltipOptions(label) {
      return { enabled: false, external: showChartTip, callbacks: { label } };
    }
    function setChart(key, selector, config) {
      const canvas = find(selector);
      if (!canvas || !root.Chart) return;
      hideChartTip();
      if (charts[key]) charts[key].destroy();
      charts[key] = new root.Chart(canvas, config);
    }
    function renderSummary(summary) {
      onSummary(summary);
      updateText("#overview-total", summary.total ?? 0);
      updateText("#overview-today", summary.today ?? 0);
      updateText("#overview-compare", compareLabel(summary.today, summary.yesterday));
      const crops = Array.isArray(summary.crops) ? summary.crops : [];
      const total = crops.reduce((sum, crop) => sum + Number(crop.count || 0), 0);
      const cropSummary = find("#overview-crop-summary");
      if (cropSummary) {
        cropSummary.replaceChildren();
        crops.forEach((crop) => {
          const label = cropLabel(crop.crop, "ไม่ระบุ");
          const percent = total ? Math.round(Number(crop.count) * 100 / total) : 0;
          const row = text("span", "");
          const dot = text("i", "", "admin-crop-dot");
          dot.style.backgroundColor = cropColor(crop.crop);
          row.append(dot, `${label} ${crop.count} (${percent}%)`);
          cropSummary.append(row);
        });
        if (!crops.length) cropSummary.append(text("span", "—"));
      }
      setChart("crops", "#overview-crops", {
        type: "doughnut",
        data: {
          labels: crops.map((crop) => cropLabel(crop.crop, "ไม่ระบุ")),
          datasets: [{ data: crops.map((crop) => Number(crop.count)), backgroundColor: crops.map((crop) => cropColor(crop.crop)), borderWidth: 0 }],
        },
        options: { responsive: true, maintainAspectRatio: false, animation: false, plugins: {
          legend: { display: false },
          tooltip: tooltipOptions(({ label, parsed }) => `${label} ${parsed} แปลง (${total ? Math.round(parsed * 100 / total) : 0}%)`),
        } },
      });
      const daily = Array.isArray(summary.daily) ? summary.daily : [];
      const dailyCanvas = find("#overview-daily");
      if (dailyCanvas) {
        const counts = daily.map(({ count }) => String(count).length);
        dailyCanvas.closest(".admin-daily-plot").style.minWidth = `${daily.length * (Math.max(1, ...counts) * 7 + 2)}px`;
        dailyCanvas.setAttribute("aria-label", `จำนวนแปลงรายวัน ${daily.map(({ date, count }) => `${date.slice(8, 10)}/${date.slice(5, 7)} ${count}`).join(", ")}`);
      }
      const dateRow = find("#overview-daily-dates");
      if (dateRow) {
        const tickCount = Math.min(daily.length > 7 ? 5 : 4, daily.length);
        const ticks = Array.from({ length: tickCount }, (_, index) => {
          const dayIndex = Math.round(index * (daily.length - 1) / Math.max(1, tickCount - 1));
          const day = daily[dayIndex];
          const label = text("span", `${day.date.slice(8, 10)}/${day.date.slice(5, 7)}`);
          if (index > 0 && index < tickCount - 1) {
            label.style.left = `${(dayIndex + 0.5) * 100 / daily.length}%`;
          }
          return label;
        });
        dateRow.replaceChildren(...ticks);
        const scroller = dateRow.closest(".admin-kpi-chart-scroll");
        if (scroller) scroller.scrollLeft = scroller.scrollWidth;
      }
      setChart("daily", "#overview-daily", {
        type: "bar",
        plugins: [dailyCountLabels],
        data: {
          labels: daily.map((day) => day.date),
          datasets: [{ label: "รายวัน", data: daily.map((day) => Number(day.count)), backgroundColor: "#0d9488", borderRadius: 4 }],
        },
        options: {
          responsive: true, maintainAspectRatio: false, animation: false,
          layout: { padding: { top: 13 } },
          interaction: { mode: "index", intersect: false },
          plugins: {
            legend: { display: false },
            tooltip: tooltipOptions(({ label, parsed }) => `${shortDate(label)} · ${parsed.y} แปลง`),
          },
          scales: {
            x: { display: false, grid: { display: false } },
            y: { beginAtZero: true, display: false, grid: { display: false } },
          },
        },
      });
    }
    async function loadSummary() {
      summaryRequest?.abort();
      const controller = new root.AbortController();
      summaryRequest = controller;
      try {
        const summary = await api.getOverview({ ...filters, days }, controller.signal);
        if (!controller.signal.aborted && !destroyed) renderSummary(summary);
      } catch (error) { report(error, controller); }
    }
    function markerIcon(active) {
      const dot = text("span", "", "admin-map-marker-dot");
      return root.L.divIcon({
        className: `admin-map-marker${active ? " is-selected" : ""}`,
        html: dot, iconSize: [24, 24], iconAnchor: [12, 12],
      });
    }
    function popup(parcel) {
      const box = text("div", "", "admin-map-popup");
      box.append(text("strong", parcel.parcelName || parcel.parcelCode || "แปลง"));
      box.append(text("p", parcel.parcelCode || "—", "admin-map-popup-code"));
      const body = text("div", "", "admin-map-popup-body");
      const actions = text("div", "", "admin-map-popup-actions");
      const button = text("button", "รายละเอียด", "admin-map-popup-details panel-button secondary");
      button.type = "button";
      button.addEventListener("click", (event) => { event.stopPropagation(); onDetails(parcel.id); });
      actions.append(button);
      box.append(body, actions);
      return { box, body, actions };
    }
    // One popup owned by the map: outlines and clustered markers are redrawn while the map
    // pans, and a popup bound to one of them would close with it.
    function openParcelPopup(parcel, latlng) {
      const controller = new root.AbortController();
      const parts = popup(parcel);
      const size = map.getSize();
      const view = root.L.popup({
        className: "admin-map-popup-shell", offset: [0, -8], autoPanPadding: [12, 12],
        minWidth: Math.min(260, size.x - 64), maxWidth: Math.min(300, size.x - 64), maxHeight: Math.max(180, size.y - 56),
      }).setLatLng(latlng).setContent(parts.box);
      view.on("remove", () => {
        controller.abort();
        if (activePopup === view) activePopup = null;
      });
      view.openOn(map);
      activePopup = view;
      const update = () => { if (activePopup === view) view.update(); };
      Promise.resolve(fillPopup(parts, parcel, controller.signal, update)).then(update, () => {});
    }
    function outlineStyle(id) {
      return String(id) === String(selected) && selected != null
        ? { color: "#0d9488", weight: 4, fillColor: "#0d9488", fillOpacity: 0.35 }
        : { color: "#0f766e", weight: 2, fillColor: "#0f766e", fillOpacity: 0.15 };
    }
    function initMap() {
      if (map || !root.L || !find("#admin-map")) return;
      const L = root.L;
      map = L.map("admin-map", { zoomControl: false, scrollWheelZoom: true }).setView([19.03, 99.89], 12);
      // Popups open above a parcel, so the bottom corner stays clear of them on a phone.
      L.control.zoom({ position: "bottomright" }).addTo(map);
      L.tileLayer("https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}", { maxZoom: 19, attribution: "Google" }).addTo(map);
      outlines = L.geoJSON([], {
        style: (feature) => outlineStyle(feature.properties.parcelId),
        onEachFeature: (feature, layer) => {
          const p = feature.properties;
          const parcel = { id: p.parcelId, parcelCode: p.parcelCode, parcelName: p.parcelName };
          layer.on("click", (event) => {
            select(parcel.id);
            onSelect(parcel.id);
            openParcelPopup(parcel, event.latlng);
          });
        },
      }).addTo(map);
      if (L.markerClusterGroup) {
        cluster = L.markerClusterGroup({
          iconCreateFunction: (group) => L.divIcon({
            className: "admin-map-cluster", html: text("span", group.getChildCount()), iconSize: [40, 40], iconAnchor: [20, 20],
          }),
        }).addTo(map);
      } else cluster = L.layerGroup().addTo(map);
      map.on("movestart", () => { outlineRequest?.abort(); });
      map.on("moveend", () => { loadOutlines(); });
      map.on("resize", () => { activePopup?.update(); });
    }
    async function loadOutlines() {
      outlineRequest?.abort();
      if (!map || !outlines) return;
      outlines.clearLayers();
      if (map.getZoom() < 15) return;
      const container = map.getContainer();
      if (!container.clientWidth || !container.clientHeight) return;
      const bounds = map.getBounds();
      if (bounds.getWest() >= bounds.getEast() || bounds.getSouth() >= bounds.getNorth()) return;
      const controller = new root.AbortController();
      outlineRequest = controller;
      try {
        const result = await api.listOutlines(bounds.toBBoxString(), filters, controller.signal);
        if (!controller.signal.aborted && !destroyed) outlines.addData(result);
      } catch (error) { report(error, controller); }
    }
    function applySelection(previous) {
      if (previous != null && previous !== selected) markers.get(previous)?.setIcon(markerIcon(false));
      if (selected != null) markers.get(selected)?.setIcon(markerIcon(true));
      outlines?.eachLayer((layer) => layer.setStyle(outlineStyle(layer.feature.properties.parcelId)));
    }
    function select(id, settings = {}) {
      const previous = selected;
      selected = id == null ? null : String(id);
      selectionFly = Boolean(settings.fly);
      applySelection(previous);
      if (selectionFly) flyToSelected();
    }
    function flyToSelected() {
      if (!selectionFly || !map || !selected) return;
      const point = points.get(selected);
      if (!point) return;
      selectionFly = false;
      const marker = markers.get(selected);
      const id = selected;
      const zoom = Math.max(17, map.getZoom());
      cancelArrival();
      if (marker) {
        const open = () => { if (selected === id && !destroyed) openParcelPopup(point, marker.getLatLng()); };
        // A resize also ends a move; opening the popup mid-flight would leave it outside the map.
        const arrived = () => {
          if (selected === id && !destroyed && map.getZoom() !== zoom) return;
          cancelArrival();
          if (selected !== id || destroyed) return;
          if (cluster?.zoomToShowLayer) cluster.zoomToShowLayer(marker, open);
          else open();
        };
        cancelArrival = () => { map.off("moveend", arrived); cancelArrival = () => {}; };
        map.on("moveend", arrived);
      }
      map.flyTo([point.lat, point.lng], zoom);
    }
    async function loadPoints() {
      pointsRequest?.abort();
      const controller = new root.AbortController();
      pointsRequest = controller;
      try {
        const response = await api.listPoints(filters, controller.signal);
        if (controller.signal.aborted || destroyed) return;
        points = new Map((Array.isArray(response.parcels) ? response.parcels : []).map((p) => [String(p.id), p]));
        markers.clear();
        cluster?.clearLayers();
        if (!cluster || !root.L) return;
        points.forEach((point, id) => {
          if (!Number.isFinite(Number(point.lat)) || !Number.isFinite(Number(point.lng))) return;
          const marker = root.L.marker([point.lat, point.lng], { icon: markerIcon(id === selected) });
          marker.on("click", () => {
            select(id);
            onSelect(id);
            openParcelPopup(point, marker.getLatLng());
          });
          markers.set(id, marker);
          cluster.addLayer(marker);
        });
        flyToSelected();
      } catch (error) { report(error, controller); }
    }
    function refresh(nextFilters = {}) {
      filters = { q: nextFilters.q || "", tambon: nextFilters.tambon || "", crop: nextFilters.crop || "" };
      outlineRequest?.abort();
      map?.closePopup();
      points.clear();
      markers.clear();
      cluster?.clearLayers();
      outlines?.clearLayers();
      initMap();
      return Promise.all([loadSummary(), loadPoints(), loadOutlines()]);
    }
    const dayControl = find("#overview-days");
    function changeDays() {
      const value = Number(dayControl.value);
      if (![7, 14, 30].includes(value)) return;
      days = value;
      loadSummary();
    }
    dayControl?.addEventListener("change", changeDays);
    function invalidateSize() { initMap(); map?.invalidateSize(); }
    function cancel() {
      summaryRequest?.abort();
      pointsRequest?.abort();
      outlineRequest?.abort();
    }
    function destroy() {
      destroyed = true;
      cancel();
      dayControl?.removeEventListener("change", changeDays);
      Object.values(charts).forEach((chart) => chart.destroy());
      if (chartTip) root.removeEventListener("scroll", hideChartTip, { capture: true });
      chartTip?.remove();
      map?.remove();
    }
    return { refresh, select, invalidateSize, cancel, destroy };
  }

  const exported = { create, createDebounce, compareLabel, cropLabel, cropColor };
  if (typeof module !== "undefined" && module.exports) module.exports = exported;
  if (root) root.AdminOverview = exported;
})(typeof window !== "undefined" ? window : globalThis);
