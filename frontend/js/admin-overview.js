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
  const COLORS = ["#0f766e", "#0d9488", "#115e59", "#64748b", "#dbe6e1"];

  function create(options) {
    const { api, onSelect = () => {}, onDetails = () => {}, onError = () => {}, onSummary = () => {} } = options;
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

    function report(error, controller) {
      if (!destroyed && !controller.signal.aborted && error?.name !== "AbortError") onError(error);
    }
    function updateText(selector, value) {
      const node = find(selector);
      if (node) node.textContent = String(value ?? "—");
    }
    function setChart(key, selector, config) {
      const canvas = find(selector);
      if (!canvas || !root.Chart) return;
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
          cropSummary.append(text("span", `${label} ${crop.count} (${percent}%)`));
        });
        if (!crops.length) cropSummary.append(text("span", "—"));
      }
      setChart("crops", "#overview-crops", {
        type: "doughnut",
        data: {
          labels: crops.map((crop) => cropLabel(crop.crop, "ไม่ระบุ")),
          datasets: [{ data: crops.map((crop) => Number(crop.count)), backgroundColor: crops.map((_, i) => COLORS[i % COLORS.length]), borderWidth: 0 }],
        },
        options: { responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { display: false } } },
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
          plugins: { legend: { display: false } },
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
      box.append(text("p", parcel.parcelCode || "—"));
      const button = text("button", "รายละเอียด", "admin-map-popup-details panel-button secondary");
      button.type = "button";
      button.addEventListener("click", (event) => { event.stopPropagation(); onDetails(parcel.id); });
      box.append(button);
      return box;
    }
    function outlineStyle(id) {
      return String(id) === String(selected) && selected != null
        ? { color: "#0d9488", weight: 4, fillColor: "#0d9488", fillOpacity: 0.35 }
        : { color: "#0f766e", weight: 2, fillColor: "#0f766e", fillOpacity: 0.15 };
    }
    function initMap() {
      if (map || !root.L || !find("#admin-map")) return;
      const L = root.L;
      map = L.map("admin-map", { zoomControl: true, scrollWheelZoom: true }).setView([19.03, 99.89], 12);
      L.tileLayer("https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}", { maxZoom: 19, attribution: "Google" }).addTo(map);
      outlines = L.geoJSON([], {
        style: (feature) => outlineStyle(feature.properties.parcelId),
        onEachFeature: (feature, layer) => {
          const p = feature.properties;
          const parcel = { id: p.parcelId, parcelCode: p.parcelCode, parcelName: p.parcelName };
          layer.bindPopup(() => popup(parcel));
          layer.on("click", () => { select(parcel.id); onSelect(parcel.id); });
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
      if (marker) {
        const open = () => { if (selected === id && !destroyed) marker.openPopup(); };
        map.once("moveend", () => {
          if (selected !== id || destroyed) return;
          if (cluster?.zoomToShowLayer) cluster.zoomToShowLayer(marker, open);
          else open();
        });
      }
      map.flyTo([point.lat, point.lng], Math.max(17, map.getZoom()));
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
          marker.bindPopup(() => popup(point));
          marker.on("click", () => { select(id); onSelect(id); });
          markers.set(id, marker);
          cluster.addLayer(marker);
        });
        flyToSelected();
      } catch (error) { report(error, controller); }
    }
    function refresh(nextFilters = {}) {
      filters = { q: nextFilters.q || "", tambon: nextFilters.tambon || "", crop: nextFilters.crop || "" };
      outlineRequest?.abort();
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
      map?.remove();
    }
    return { refresh, select, invalidateSize, cancel, destroy };
  }

  const exported = { create, createDebounce, compareLabel, cropLabel };
  if (typeof module !== "undefined" && module.exports) module.exports = exported;
  if (root) root.AdminOverview = exported;
})(typeof window !== "undefined" ? window : globalThis);
