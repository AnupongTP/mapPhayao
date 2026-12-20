(function (root) {
  "use strict";

  const REAL_LAYER_URLS = {
    soil: (parcel) => [`data/layers/${parcel.crop === "maize" ? "maize" : "rice"}_potential_display.geojson`],
    water: () => ["data/layers/stream_display.geojson", "data/layers/irrigation_canal.geojson"],
  };
  const suitability = [
    ["S1", "#74ff00", "เหมาะสมสูง"],
    ["S2", "#ffbf00", "เหมาะสมปานกลาง"],
    ["S3", "#ff6900", "เหมาะสมเล็กน้อย"],
    ["N", "#ff0c00", "ไม่เหมาะสม"],
  ];

  function escape(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  }

  function create(app) {
    let host = null;
    let map = null;
    let parcelLayers = [];
    let overlayLayer = null;
    let overlayAbort = null;
    let overlayCache = {};
    let activeLayer = null;
    let drawerOpen = false;
    let parcelMenuOpen = false;
    let openParcelId = null;
    let drawing = null;
    let drawGroup = null;
    let drawDialogOpen = false;
    let saving = false;
    let pendingDrawRoute = null;
    let mapResizeObserver = null;
    let postSaveTabBarTimer = null;

    const state = () => app.state();
    const parcels = () => app.allParcels().map((parcel) => {
      const saved = app.parcelState(parcel.id);
      return { ...parcel, polygon: saved.points || saved.polygon || parcel.polygon };
    });
    const parcelById = (id) => parcels().find((parcel) => parcel.id === id);
    const cropName = (crop) => crop === "maize" ? "ข้าวโพด" : "ข้าว";
    const varietyName = (id) => app.data.varieties[id]?.name || "ไม่ทราบพันธุ์";
    const areaText = (parcel) => parcel.areaText || app.parcels.raiText(parcel.areaM2 || 0);
    const waterStatus = (parcel) => app.parcelState(parcel.id).water?.confirmed ? "ยืนยันแล้ว" : "รอยืนยัน";
    const localDateTime = (value) => {
      if (!value) return "—";
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return "—";
      return `${app.thaiDate(date)} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
    };
    const leafletPoints = (parcel) => (parcel.polygon || parcel.points || []).map(([lat, lon]) => [lat, lon]);
    const mainElement = () => host?.closest("#proto-main");

    function render(element) {
      host = element;
      removeMapInstance();
      host.replaceChildren();
      host.innerHTML = `<div class="proto-map-canvas" id="proto-map-canvas" role="region" aria-label="แผนที่แปลง"><div class="proto-map-controls" aria-label="เครื่องมือแผนที่">
        <div class="proto-map-zoom"><button type="button" data-map-action="zoom-in" aria-label="ซูมเข้า">+</button><button type="button" data-map-action="zoom-out" aria-label="ซูมออก">−</button></div>
        <button type="button" class="proto-map-control" data-map-action="layers" aria-label="ชั้นข้อมูลแผนที่">${app.icon("layers")}</button>
        <button type="button" class="proto-map-parcel-toggle" data-map-action="parcel-menu" aria-expanded="${parcelMenuOpen}">${app.icon("parcels")}<span>แปลง</span>${app.icon(parcelMenuOpen ? "chevron-up" : "chevron-down")}</button>
        ${parcelMenuOpen ? `<div class="proto-map-parcel-menu"><button type="button" data-map-action="start-draw">${app.icon("draw")}วาดพื้นที่แปลง</button><button type="button" data-map-action="my-parcels">${app.icon("parcels")}แปลงของฉัน</button></div>` : ""}
        ${drawerOpen ? renderLayersDrawer() : ""}
      </div><button type="button" class="proto-map-locate" data-map-action="locate" aria-label="ตำแหน่งของฉัน">${app.icon("locate")}</button>
      ${activeLayer === "detectedFlood" ? `<div class="proto-detected-flood-label">${app.icon("info")}ข้อมูลสาธิต · ภาพวันที่ 20 ธ.ค. 2569</div>` : ""}
      ${drawing ? renderDrawControls() : ""}</div>`;
      createLeafletMap();
      if (drawing) renderDraft();
      mainElement()?.classList.toggle("proto-draw-active", Boolean(drawing));
      if (openParcelId && parcelById(openParcelId)) requestAnimationFrame(() => openParcelSheet(openParcelId));
    }

    function createLeafletMap() {
      const node = host?.querySelector("#proto-map-canvas");
      if (!node || !root.L) return;
      const parcel = parcelById(state().selectedParcelId) || parcels()[0];
      if (!parcel) return;
      const points = leafletPoints(parcel);
      map = root.L.map(node, { zoomControl: false, attributionControl: true, zoomAnimation: false, trackResize: false }).setView(points[0] || [19.1, 99.87], 16);
      root.L.tileLayer("https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}", { maxZoom: 20, attribution: "Google" }).addTo(map);
      drawParcels();
      drawLayerOverlay();
      requestAnimationFrame(() => map?.invalidateSize());
      if (typeof ResizeObserver !== "undefined") {
        mapResizeObserver = new ResizeObserver(() => map?.invalidateSize({ pan: false }));
        mapResizeObserver.observe(node);
      }
      if (window.ProtoLogic?.isPrototypeHost?.(window.location.hostname)) {
        window.__protoMapForTest = {
          panBy(offset) { map?.panBy(offset, { animate: false }); },
          zoomIn() { map?.zoomIn(); },
          center() { const point = map?.getCenter(); return point ? [point.lat, point.lng] : null; },
        };
      }
    }

    function destroy() {
      if (overlayAbort) overlayAbort.abort();
      overlayAbort = null;
      removeMapInstance();
      if (window.__protoMapForTest) delete window.__protoMapForTest;
      host = null;
    }

    function removeMapInstance() {
      mapResizeObserver?.disconnect();
      mapResizeObserver = null;
      if (map) {
        map.off();
        map.remove();
        map = null;
      }
      parcelLayers = [];
      overlayLayer = null;
      drawGroup = null;
    }

    function drawParcels() {
      if (!map) return;
      parcelLayers = [];
      const all = parcels();
      for (const parcel of all) {
        const points = leafletPoints(parcel);
        if (points.length < 3) continue;
        const layer = root.L.polygon(points, {
          color: parcel.user ? "#0f766e" : "#0f766e",
          weight: parcel.user ? 3 : 2,
          dashArray: parcel.user ? "" : "",
          fillColor: "#0f766e",
          fillOpacity: parcel.id === state().selectedParcelId ? 0.24 : 0.15,
        }).addTo(map);
        layer.on("click", () => openParcelSheet(parcel.id));
        parcelLayers.push({ parcel, layer });
      }
      const selected = parcelLayers.find((item) => item.parcel.id === state().selectedParcelId)?.layer || parcelLayers[0]?.layer;
      if (selected) map.fitBounds(selected.getBounds(), { padding: [48, 48], maxZoom: 17 });
      for (const item of parcelLayers) item.layer.bringToFront();
    }

    function renderLayersDrawer() {
      const rows = [
        { id: "soil", title: `ดินเหมาะปลูก${cropName(parcelById(state().selectedParcelId)?.crop)}`, color: "#ffbf00", date: "วันที่ข้อมูล · กรมพัฒนาที่ดิน 2567", scale: "มาตราส่วน 1:25,000" },
        { id: "flood", title: "น้ำท่วมซ้ำซาก", color: "#7CB9DE", date: "วันที่ข้อมูล · 2567", scale: "มาตราส่วน 1:25,000" },
        { id: "detectedFlood", title: "น้ำท่วมที่ตรวจพบล่าสุด (ตัวอย่าง)", color: "#7CB9DE", date: "วันที่ข้อมูล · ภาพ 20 ธ.ค. 2569", scale: "ความละเอียดตามภาพดาวเทียม · ยังไม่ได้เชื่อม GISTDA" },
        { id: "rain", title: "ฝน", color: "#8ab5a3", date: "วันที่ข้อมูล · พยากรณ์ 3 วันข้างหน้า", scale: "ความละเอียดราว 50 กม." },
        { id: "water", title: "แหล่งน้ำ", color: "#4b9ec2", date: "วันที่ข้อมูล · ชั้นข้อมูลของแอป", scale: "มาตราส่วน 1:25,000" },
      ];
      return `<section class="proto-map-layers-drawer" aria-label="ชั้นข้อมูลแผนที่"><h2>ชั้นข้อมูล</h2>${rows.map((row) => `<div class="proto-map-layer-row" data-map-layer="${row.id}"><span class="proto-map-layer-key" style="--proto-layer-color:${row.color}" aria-hidden="true"></span><div class="proto-map-layer-copy"><strong>${row.title}</strong><span>${row.date}</span><span>${row.scale}</span></div><button type="button" data-map-action="toggle-layer" data-layer-id="${row.id}" aria-label="${row.title}" aria-pressed="${activeLayer === row.id}" class="proto-map-layer-switch">${activeLayer === row.id ? `${app.icon("confirm")}แสดงอยู่` : "แสดง"}</button></div>`).join("")}</section>`;
    }

    function pointInRing(point, ring) {
      let inside = false;
      const [x, y] = point;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i]; const [xj, yj] = ring[j];
        if (((yi > y) !== (yj > y)) && x < (xj - xi) * (y - yi) / ((yj - yi) || Number.EPSILON) + xi) inside = !inside;
      }
      return inside;
    }

    function featureContains(feature, point) {
      const geometry = feature?.geometry;
      if (!geometry) return false;
      const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.type === "MultiPolygon" ? geometry.coordinates : [];
      return polygons.some((polygon) => pointInRing(point, polygon[0] || []) && !(polygon.slice(1).some((hole) => pointInRing(point, hole))));
    }

    function soilKey(parcel) { return `soil:${parcel.id}:${parcel.crop}`; }
    const soilChecked = {};
    async function ensureSoil(parcel) {
      const key = soilKey(parcel);
      if (overlayCache[key] || soilChecked[key]) return;
      try {
        overlayCache[key] = await loadLayerParts("soil", parcel);
      } catch { /* shown as not checked */ }
      soilChecked[key] = true;
      const node = root.document?.querySelector(`[data-map-soil="${parcel.id}"]`);
      if (node) node.textContent = `ความเหมาะสมของดิน · ${soilAt(parcel) || "ยังไม่ได้ตรวจ"}`;
    }

    function soilAt(parcel) {
      const parts = overlayCache[soilKey(parcel)];
      if (!parts) return null;
      const [lat, lon] = app.parcels.centroid(parcel.polygon || []);
      const feature = parts.flatMap((part) => part.features || []).find((item) => featureContains(item, [lon, lat]));
      const code = String(feature?.properties?.suitabilit || "").trim().toUpperCase();
      return suitability.find((item) => item[0] === code)?.[2] || null;
    }

    function factField(parcel, key) {
      const config = app.data.factChoices[key];
      const facts = app.parcelState(parcel.id).facts || parcel.facts || {};
      if (key === "limits") {
        const selected = Array.isArray(facts.limits) ? facts.limits : [];
        return `<fieldset class="proto-map-fact-field"><legend>${config.label}</legend><div class="proto-map-fact-choices">${config.choices.map((choice) => `<label><input type="checkbox" data-map-fact="limits" value="${escape(choice)}" ${selected.includes(choice) ? "checked" : ""}>${escape(choice)}</label>`).join("")}</div></fieldset>`;
      }
      const value = facts[key] || "ไม่ทราบ";
      return `<label class="proto-map-fact-field">${escape(config.label)}<select name="parcel-fact-${key}" data-map-fact="${key}">${config.choices.map((choice) => `<option value="${escape(choice)}" ${choice === value ? "selected" : ""}>${escape(choice)}</option>`).join("")}</select></label>`;
    }

    function systemSoil(parcel) {
      return app.parcelState(parcel.id).analysis?.soil || parcel.soil || null;
    }

    function systemSoilLines(parcel) {
      const soil = systemSoil(parcel);
      const facts = app.parcelState(parcel.id).facts || {};
      if (!soil) return `<p>ยังไม่ได้ตรวจ · กด “วิเคราะห์ใหม่” ในแปลงของฉัน</p>`;
      const texture = facts.soil && facts.soil !== "ไม่ทราบ" ? `${facts.soil} (แก้โดยผู้ใช้)` : soil.texture || "ไม่ทราบ";
      const drainage = facts.drainage && facts.drainage !== "ไม่ทราบ" ? `${facts.drainage} (แก้โดยผู้ใช้)` : soil.drainage || "ไม่ทราบ";
      return `<p>${escape(soil.series || "ชุดดิน")} · เนื้อดิน ${escape(texture)} · ${escape(drainage)}</p><p class="proto-map-detail-demo">ตัวอย่าง · แอปจริงดึงจากชุดดิน กรมพัฒนาที่ดิน</p>`;
    }

    function openParcelSheet(id) {
      const parcel = parcelById(id);
      if (!parcel) return;
      openParcelId = id;
      state().selectedParcelId = id;
      app.save();
      const parcelState = app.parcelState(id);
      const cycle = parcelState.cycle || {};
      const water = parcelState.water || parcel.water || {};
      const soil = soilAt(parcel) || (soilChecked[soilKey(parcel)] ? "ยังไม่ได้ตรวจ" : "กำลังตรวจ…");
      const history = parcelState.boundaryHistory || [];
      const facts = parcelState.facts || {};
      const sourceNames = (water.sources || []).map((source) => ({ rain: "น้ำฝน", irrigation: "ระบบชลประทาน", surface: "แม่น้ำ / ลำห้วย / คลองธรรมชาติ", pond: "สระ / บ่อกักเก็บน้ำ" }[source] || source));
      const status = waterStatus(parcel);
      const statusIcon = status === "ยืนยันแล้ว" ? app.icon("confirm") : app.icon("info");
      const body = `<div class="proto-map-parcel-sheet" data-map-sheet="parcel"><div class="proto-map-parcel-summary"><span>${escape(areaText(parcel))} · ${escape(cropName(parcel.crop))} · ${escape(varietyName(parcel.varietyId))}</span></div>
        <section class="proto-map-parcel-section"><h3>มีน้ำใช้นอกจากฝนไหม <span class="proto-map-water-status">${statusIcon}${status}</span></h3><p>แหล่งน้ำ: ${sourceNames.length ? escape(sourceNames.join(" · ")) : "ยังไม่ได้บอก"}</p><button type="button" class="proto-button proto-button-neutral" data-proto-action="confirm-water">${status === "ยืนยันแล้ว" ? "แก้คำตอบเรื่องน้ำ" : "ตอบเรื่องน้ำ"}</button></section>
        <section class="proto-map-parcel-section"><h3>รอบปลูกตอนนี้</h3><p>${escape(({ planning: "ยังไม่ได้วางแผน", planned: "วางแผนปลูกแล้ว", planted: "กำลังปลูก", harvested: "เก็บเกี่ยวแล้ว" })[cycle.status] || "ยังไม่ได้วางแผน")}</p></section>
        <button type="button" class="proto-button proto-button-primary proto-primary-cta" data-map-action="open-plan" data-parcel-id="${escape(id)}">ดูแผนปลูกแปลงนี้</button>
        <section class="proto-map-parcel-section proto-map-facts"><h3>ข้อมูลดินจากระบบ</h3><div data-map-soil-lines>${systemSoilLines(parcel)}</div><p class="proto-map-soil" data-map-soil="${escape(id)}">ความเหมาะสมของดิน · ${escape(soil)}</p><details class="proto-map-soil-correct" ${facts.soil && facts.soil !== "ไม่ทราบ" || facts.drainage && facts.drainage !== "ไม่ทราบ" ? "open" : ""}><summary>ในแปลงจริงไม่ตรง? แก้</summary>${factField(parcel, "soil")}${factField(parcel, "drainage")}</details>${factField(parcel, "limits")}</section>
        <div class="proto-map-parcel-actions"><button type="button" class="proto-button proto-button-neutral" data-map-action="edit-boundary" data-parcel-id="${escape(id)}">${app.icon("edit")}แก้ขอบเขต</button>${parcel.user ? `<button type="button" class="proto-button proto-button-quiet-danger" data-map-action="delete-parcel" data-parcel-id="${escape(id)}">${app.icon("trash")}ลบแปลง</button>` : ""}</div>
        <section class="proto-map-parcel-section"><h3>ประวัติการแก้ไข</h3>${history.length ? `<ul class="proto-boundary-history">${history.map((item) => `<li>แก้ขอบเขตโดย ${escape(item.by || "ผู้ใช้")} · ${escape(localDateTime(item.at))}</li>`).join("")}</ul>` : `<p>ยังไม่มีประวัติการแก้ไข</p>`}</section><p class="proto-map-detail-demo">ข้อมูลสาธิต · การเปลี่ยนแปลงเก็บไว้ในเครื่องนี้</p></div>`;
      app.openOverlay(parcel.name, body, { footer: "" });
      overlayFieldsChanged();
      ensureSoil(parcel);
    }

    function overlayFieldsChanged() {
      const body = document.querySelector("#proto-overlay .proto-sheet-body");
      if (body) body.querySelectorAll("select, input").forEach((field) => field.addEventListener("change", onFactChange));
    }

    function onFactChange(event) {
      const target = event.target;
      const key = target.dataset.mapFact;
      if (!key || !openParcelId) return;
      const targetState = app.parcelState(openParcelId);
      targetState.facts = targetState.facts || {};
      if (key === "limits") {
        targetState.facts.limits = Array.from(document.querySelectorAll('#proto-overlay [data-map-fact="limits"]:checked')).map((input) => input.value);
      } else targetState.facts[key] = target.value;
      app.save();
      const lines = document.querySelector("#proto-overlay [data-map-soil-lines]");
      const parcel = parcelById(openParcelId);
      if (lines && parcel) lines.innerHTML = systemSoilLines(parcel);
    }

    function toggleDrawer() {
      drawerOpen = !drawerOpen;
      parcelMenuOpen = false;
      render(host);
    }

    function toggleLayer(layerId) {
      if (activeLayer === layerId) {
        activeLayer = null;
        if (overlayAbort) overlayAbort.abort();
        overlayAbort = null;
        drawerOpen = true;
        return render(host);
      }
      if (overlayAbort) overlayAbort.abort();
      activeLayer = layerId;
      drawerOpen = true;
      render(host);
      if (layerId === "soil" || layerId === "water") fetchRealLayer(layerId, parcelById(state().selectedParcelId));
    }

    function featureNear(feature, parcel) {
      const [lat, lon] = app.parcels.centroid(parcel.polygon || []);
      const bounds = { west: lon - 0.03, east: lon + 0.03, south: lat - 0.03, north: lat + 0.03 };
      let near = false;
      const visit = (coords) => {
        if (near || !Array.isArray(coords)) return;
        if (typeof coords[0] === "number") {
          if (coords[0] >= bounds.west && coords[0] <= bounds.east && coords[1] >= bounds.south && coords[1] <= bounds.north) near = true;
          return;
        }
        coords.forEach(visit);
      };
      visit(feature?.geometry?.coordinates);
      return near;
    }

    function layerKey(layerId, parcel) { return layerId === "soil" ? soilKey(parcel) : `${layerId}:${parcel.id}`; }
    async function loadLayerParts(layerId, parcel, signal) {
      const urls = REAL_LAYER_URLS[layerId](parcel);
      return Promise.all(urls.map(async (url) => {
        const response = await fetch(url, signal ? { signal } : undefined);
        if (!response.ok) throw new Error("layer unavailable");
        const geojson = await response.json();
        const features = (geojson.features || []).filter((feature) => featureNear(feature, parcel));
        return { url, features };
      }));
    }

    async function fetchRealLayer(layerId, parcel) {
      if (!parcel || overlayCache[layerKey(layerId, parcel)]) return drawLayerOverlay();
      overlayAbort = new AbortController();
      try {
        const results = await loadLayerParts(layerId, parcel, overlayAbort.signal);
        overlayCache[layerKey(layerId, parcel)] = results;
        if (activeLayer === layerId) drawLayerOverlay();
      } catch (error) {
        if (error?.name !== "AbortError") {
          activeLayer = null;
          app.showToast("โหลดชั้นข้อมูลไม่สำเร็จ ลองเปิดอีกครั้ง");
          render(host);
        }
      } finally {
        overlayAbort = null;
      }
    }

    function clearOverlay() {
      if (overlayLayer && map?.hasLayer(overlayLayer)) map.removeLayer(overlayLayer);
      overlayLayer = null;
    }

    function drawLayerOverlay() {
      if (!map) return;
      clearOverlay();
      if (!activeLayer) return;
      if (activeLayer === "soil" || activeLayer === "water") {
        const selected = parcelById(state().selectedParcelId);
        const parts = selected ? overlayCache[layerKey(activeLayer, selected)] : null;
        if (!parts) return;
        overlayLayer = root.L.layerGroup().addTo(map);
        for (const part of parts) {
          const isSoil = activeLayer === "soil";
          root.L.geoJSON({ type: "FeatureCollection", features: part.features }, {
            interactive: false,
            style: isSoil
              ? (feature) => ({ color: "#475569", weight: 1, opacity: 0.65, fillColor: suitability.find((entry) => entry[0] === String(feature.properties?.suitabilit || "").trim().toUpperCase())?.[1] || "#64748b", fillOpacity: 0.4 })
              : { color: part.url.includes("canal") ? "#0891b2" : "#003EBA", weight: 2, opacity: 1 },
          }).addTo(overlayLayer);
        }
      } else if (activeLayer === "rain") {
        overlayLayer = root.L.layerGroup().addTo(map);
        const selected = parcelById(state().selectedParcelId);
        const forecast = selected && app.liveForecast?.(selected.id);
        const total = forecast?.data?.slice?.(0, 3).reduce((sum, day) => sum + (Number(day.mm) || 0), 0);
        if (selected) root.L.circleMarker(app.parcels.centroid(selected.polygon).slice().reverse(), { radius: 9, color: "#0f766e", weight: 2, fillColor: "#ffffff", fillOpacity: 1 })
          .bindTooltip(`ฝน 3 วัน ${app.thaiNumber(total || 0, 1)} มม.`, { permanent: true, direction: "top" }).addTo(overlayLayer);
      } else {
        const layer = app.data.layers[activeLayer];
        if (!layer?.geojson) return;
        overlayLayer = root.L.geoJSON(layer.geojson, {
          interactive: false,
          style: () => ({ color: layer.legend?.[0]?.color || "#7CB9DE", fillColor: layer.legend?.[0]?.color || "#7CB9DE", weight: 2, fillOpacity: 0.3 }),
          pointToLayer: (_feature, latlng) => root.L.circleMarker(latlng, { radius: 6, color: layer.legend?.[0]?.color || "#7CB9DE", fillOpacity: 0.8 }),
        }).addTo(map);
      }
      parcelLayers.forEach(({ layer }) => layer.bringToFront());
    }

    function startDraw(options = {}) {
      if (!drawing) {
        const parcel = options.editId ? parcelById(options.editId) : null;
        drawing = { editId: options.editId || null, points: parcel ? (parcel.polygon || []).map((point) => [...point]) : [], details: null };
      }
      app.setTabBarHidden(true);
      render(host);
    }

    function renderDrawControls() {
      const distinct = app.parcels.distinctPoints(drawing.points);
      const validity = app.parcels.drawValidity(drawing.points);
      const area = app.parcels.raiText(app.parcels.polygonAreaM2(drawing.points));
      return `<div class="proto-map-draw-hud"><div class="proto-draw-top"><div><strong class="proto-draw-area" aria-live="polite">${escape(area)}</strong>${!validity.ok ? `<span class="proto-draw-reason">${escape(validity.reason)}</span>` : ""}<span class="proto-draw-point-count">${distinct.length} จุด</span></div><button type="button" class="proto-draw-help" data-map-action="draw-help" aria-label="วิธีวาดแปลง">?</button><button type="button" class="proto-draw-cancel" data-map-action="cancel-draw" aria-label="ยกเลิกการวาด">×</button></div><div class="proto-draw-actions"><button type="button" class="proto-button proto-button-neutral" data-map-action="undo-point" ${drawing.points.length ? "" : "disabled"}>${app.icon("undo")}ย้อนจุด</button><button type="button" class="proto-button proto-button-primary proto-draw-add" data-map-action="add-point">${app.icon("add")}เพิ่มจุด</button><button type="button" class="proto-button proto-button-neutral" data-map-action="finish-draw" ${validity.ok ? "" : "disabled"}>${app.icon("confirm")}เสร็จสิ้น</button></div><span class="proto-map-crosshair" aria-hidden="true"></span></div>`;
    }

    function renderDraft() {
      if (!map || !drawing) return;
      if (drawGroup) map.removeLayer(drawGroup);
      drawGroup = root.L.layerGroup().addTo(map);
      const points = app.parcels.distinctPoints(drawing.points).map(([lat, lon]) => [lat, lon]);
      if (points.length >= 2) {
        const polygon = root.L.polygon(points, { color: "#0f766e", weight: 3, fillColor: "#0f766e", fillOpacity: points.length >= 3 ? 0.14 : 0 }).addTo(drawGroup);
        if (points.length >= 3) polygon.getElement()?.classList.add("proto-map-draw-boundary");
      }
      points.forEach((point) => root.L.circleMarker(point, { radius: 6, color: "#0f766e", weight: 2, fillColor: "#ffffff", fillOpacity: 1 }).addTo(drawGroup));
    }

    function addPoint() {
      if (!map || !drawing) return;
      const center = map.getCenter();
      drawing.points.push([center.lat, center.lng]);
      renderDraft();
      renderDrawHud();
    }

    function renderDrawHud() {
      const hud = host?.querySelector(".proto-map-draw-hud");
      if (!hud) return;
      hud.outerHTML = renderDrawControls();
    }

    function undoPoint() {
      if (!drawing?.points.length) return;
      drawing.points.pop();
      renderDraft();
      renderDrawHud();
    }

    function finishDraw() {
      if (!drawing || !app.parcels.drawValidity(drawing.points).ok) return;
      openDrawDetails();
    }

    function brieflyKeepTabBarHidden() {
      app.setTabBarHidden(true);
      if (postSaveTabBarTimer) root.clearTimeout(postSaveTabBarTimer);
      postSaveTabBarTimer = root.setTimeout(() => {
        postSaveTabBarTimer = null;
        app.setTabBarHidden(false);
      }, 450);
    }

    function openDrawDetails() {
      const editing = drawing.editId ? parcelById(drawing.editId) : null;
      const defaultName = editing?.name || app.parcels.nextParcelName(parcels().map((parcel) => parcel.name));
      const crops = [{ id: "rice", label: "ข้าว" }, { id: "maize", label: "ข้าวโพด" }];
      const crop = editing?.crop || "rice";
      const varieties = Object.entries(app.data.varieties).filter(([, variety]) => variety.crop === crop);
      const sourceLabels = { rain: "น้ำฝน", irrigation: "ระบบชลประทาน", surface: "แม่น้ำ / ลำห้วย / คลองธรรมชาติ", pond: "สระ / บ่อกักเก็บน้ำ" };
      const body = `<div class="proto-map-draw-form" data-map-draw-form="true"><label class="proto-field">ชื่อแปลง<input name="draw-parcel-name" value="${escape(defaultName)}" required></label><fieldset class="proto-map-draw-crops"><legend>ชนิดพืช</legend>${crops.map((item) => `<label class="proto-map-crop-choice"><input type="radio" name="draw-parcel-crop" value="${item.id}" ${crop === item.id ? "checked" : ""}>${item.label}</label>`).join("")}</fieldset><label class="proto-field">พันธุ์<select name="draw-parcel-variety">${varieties.map(([id, variety]) => `<option value="${escape(id)}" ${id === (editing?.varietyId || varieties[0]?.[0]) ? "selected" : ""}>${escape(variety.name)}</option>`).join("")}</select></label><fieldset class="proto-fieldset"><legend>แหล่งน้ำที่ใช้</legend><div class="proto-choice-list">${Object.entries(sourceLabels).map(([id, label]) => `<label class="proto-choice"><input type="checkbox" name="draw-water" value="${id}" ${(editing ? (app.parcelState(editing.id).water?.sources || editing.waterSources || []) : []).includes(id) ? "checked" : ""}>${label}</label>`).join("")}</div></fieldset><p class="proto-hint">ข้อมูลดินระบบหาให้เองจากตำแหน่งแปลง</p><p class="proto-map-detail-demo">บันทึกในต้นแบบบนเครื่องนี้เท่านั้น</p></div>`;
      drawDialogOpen = true;
      app.openOverlay(editing ? "แก้ขอบเขตแปลง" : "เพิ่มข้อมูลแปลง", body, { footer: `<button type="button" class="proto-button proto-button-neutral" data-map-action="cancel-details">ยกเลิก</button><button type="button" class="proto-button proto-button-primary" data-map-action="save-draw" ${saving ? "disabled" : ""}>${editing ? "บันทึกขอบเขต" : "บันทึกแปลง"}</button>` });
      document.querySelectorAll('#proto-overlay [name="draw-parcel-crop"]').forEach((input) => input.addEventListener("change", onDrawCropChanged));
    }

    function onDrawCropChanged(event) {
      const crop = event.target.value;
      const select = document.querySelector('#proto-overlay [name="draw-parcel-variety"]');
      if (!select) return;
      const varieties = Object.entries(app.data.varieties).filter(([, variety]) => variety.crop === crop);
      select.innerHTML = varieties.map(([id, variety]) => `<option value="${escape(id)}">${escape(variety.name)}</option>`).join("");
    }

    function saveDraw() {
      if (saving || !drawing) return;
      const points = app.parcels.distinctPoints(drawing.points);
      const validity = app.parcels.drawValidity(points);
      if (!validity.ok) return app.showToast(validity.reason);
      const form = document.querySelector("#proto-overlay .proto-map-draw-form");
      const name = form?.querySelector('[name="draw-parcel-name"]')?.value.trim();
      if (!name) return app.showToast("กรอกชื่อแปลงก่อนบันทึก");
      saving = true;
      const button = document.querySelector('#proto-overlay [data-map-action="save-draw"]');
      if (button) button.disabled = true;
      const crop = form.querySelector('[name="draw-parcel-crop"]:checked')?.value || "rice";
      const varietyId = form.querySelector('[name="draw-parcel-variety"]')?.value || Object.keys(app.data.varieties).find((id) => app.data.varieties[id].crop === crop);
      const waterSources = Array.from(form.querySelectorAll('[name="draw-water"]:checked')).map((input) => input.value);
      const areaM2 = app.parcels.polygonAreaM2(points);
      const now = app.logic.dateIso(app.today());
      if (drawing.editId) {
        const parcel = parcelById(drawing.editId);
        const target = app.parcelState(drawing.editId);
        target.points = points;
        target.areaM2 = areaM2;
        target.areaText = app.parcels.raiText(areaM2);
        target.boundaryHistory = target.boundaryHistory || [];
        target.boundaryHistory.push({ by: state().profile?.name || "ผู้ใช้", at: new Date().toISOString() });
        if (target.waterSources) target.waterSources = waterSources;
        target.water = { ...(target.water || {}), sources: waterSources.filter((key) => key !== "other") };
        saving = false;
        drawDialogOpen = false;
        drawing = null;
        openParcelId = parcel.id;
        app.closeOverlay();
        app.setTabBarHidden(false);
        app.save();
        app.go("#map");
        brieflyKeepTabBarHidden();
        app.showToast("บันทึกขอบเขตแล้ว · เก็บในเครื่องนี้เท่านั้น");
        return;
      }
      const used = new Set((state().userParcels || []).map((parcel) => Number(String(parcel.id).slice(1))).filter(Number.isInteger));
      let number = 1;
      while (used.has(number)) number += 1;
      const id = `u${number}`;
      const defaultFacts = { soil: "ไม่ทราบ", drainage: "ไม่ทราบ", limits: [] };
      const areaRai = areaM2 / 1600;
      const commodityId = crop === "maize" ? "maize_feed" : "rice_jasmine";
      const parcelForEstimate = { areaRai, crop, commodityId };
      const estimate = app.logic.estimateDefaults(parcelForEstimate, app.data);
      const userParcel = {
        id, name, crop, varietyId, commodityId, points, polygon: points, areaM2,
        areaText: app.parcels.raiText(areaM2), areaRai, waterSources, facts: defaultFacts,
        user: true, createdAt: now, boundaryHistory: [],
        water: { sources: waterSources, other: "", confirmed: false, access: "unsure", fromMonth: null, toMonth: null, limits: "", confirmedBy: null, confirmedAt: null },
        cycle: { status: "planning", plan: null, plantedDate: null, harvestDate: null, harvest: null, estimate, alerts: {}, activities: [], history: [], createdAt: now, updatedAt: now },
      };
      state().userParcels = state().userParcels || [];
      state().userParcels.push(userParcel);
      saving = false;
      drawDialogOpen = false;
      drawing = null;
      state().selectedParcelId = id;
      openParcelId = id;
      app.closeOverlay();
      app.setTabBarHidden(false);
      app.save();
      app.go("#map");
      brieflyKeepTabBarHidden();
      app.showToast("บันทึกแปลงแล้ว (เก็บในเครื่องนี้เท่านั้น)");
    }

    function showHelp() {
      const steps = app.data.drawHelp.map((line, index) => `<li><span>${index + 1}</span><p>${escape(line)}</p></li>`).join("");
      app.openOverlay("วิธีวาดแปลง", `<ol class="proto-map-help-list">${steps}</ol><p class="proto-map-detail-demo">เจ้าหน้าที่หรือลูกหลานช่วยวาดได้</p>`);
    }

    function requestCancelDraw() {
      if (!drawing) return false;
      const points = app.parcels.distinctPoints(drawing.points);
      if (!points.length) {
        drawing = null;
        app.setTabBarHidden(false);
        return false;
      }
      app.openOverlay("ยกเลิกการวาด? จุดที่วางไว้จะหายไป", `<p class="proto-copy">ต้องการออกจากหน้าวาดแปลงหรือไม่</p>`, { kind: "dialog", footer: `<button type="button" class="proto-button proto-button-neutral" data-map-action="keep-drawing">อยู่หน้านี้ต่อ</button><button type="button" class="proto-button proto-button-danger" data-map-action="discard-drawing">ทิ้งจุดและออก</button>` });
      return true;
    }

    function cancelDraw() {
      const target = pendingDrawRoute || "#map";
      pendingDrawRoute = null;
      drawing = null;
      saving = false;
      openParcelId = null;
      app.setTabBarHidden(false);
      app.closeOverlay();
      app.go(target);
    }

    function deleteConfirm(id) {
      const parcel = parcelById(id);
      if (!parcel) return;
      app.openOverlay("ลบแปลงนี้?", `<p class="proto-copy">ลบ ${escape(parcel.name)} และแผนปลูกที่เกี่ยวข้องออกจากข้อมูลในเครื่องนี้</p>`, { kind: "dialog", footer: `<button type="button" class="proto-button proto-button-neutral" data-map-action="keep-parcel">ยกเลิก</button><button type="button" class="proto-button proto-button-danger" data-map-action="confirm-delete" data-parcel-id="${escape(id)}">ยืนยันลบแปลง</button>` });
    }

    function deleteParcel(id) {
      const wasUser = (state().userParcels || []).some((parcel) => parcel.id === id);
      state().userParcels = (state().userParcels || []).filter((parcel) => parcel.id !== id);
      if (wasUser) delete state().parcels[id];
      else state().deletedParcelIds = [...new Set([...(state().deletedParcelIds || []), id])];
      delete state().alertDelivery[id];
      if (state().selectedParcelId === id) state().selectedParcelId = parcels()[0]?.id || "p1";
      openParcelId = null;
      app.closeOverlay();
      app.save();
      app.render();
      app.showToast("ลบแปลงออกจากข้อมูลในเครื่องแล้ว");
    }

    let listSearch = "";
    let expandedCardId = null;

    function parcelDateLine(parcel) {
      const cycle = app.parcelState(parcel.id).cycle || {};
      if (cycle.plantedDate) return `ปลูก ${app.thaiDate(cycle.plantedDate)}`;
      return ({ planning: "ยังไม่ได้วางแผน", planned: "วางแผนปลูกแล้ว", harvested: "เก็บเกี่ยวแล้ว" })[cycle.status] || "ยังไม่ได้วางแผน";
    }

    function parcelCards() {
      const term = listSearch.trim().toLocaleLowerCase();
      const rows = parcels().filter((parcel) => !term || [parcel.name, cropName(parcel.crop), varietyName(parcel.varietyId)].some((value) => String(value || "").toLocaleLowerCase().includes(term)));
      if (!rows.length) return `<p class="proto-saved-empty">${term ? "ไม่พบแปลงที่ค้นหา" : "ยังไม่มีแปลง"}</p>`;
      return rows.map((parcel) => {
        const id = escape(parcel.id);
        const open = expandedCardId === parcel.id;
        const button = (action, label, iconName, extra = "") => `<button type="button" class="proto-parcel-action ${extra}" data-map-action="${action}" data-parcel-id="${id}">${app.icon(iconName)}${label}</button>`;
        return `<article class="proto-saved-card${open ? " is-expanded" : ""}" data-saved-card="${id}"><button type="button" class="proto-saved-header" data-map-action="toggle-card" data-parcel-id="${id}" aria-expanded="${open}" aria-controls="proto-saved-actions-${id}"><span class="proto-saved-title"><span class="proto-saved-name">${escape(parcel.name)}</span><span class="proto-saved-summary">${escape(cropName(parcel.crop))} · ${escape(varietyName(parcel.varietyId))} · ${escape(areaText(parcel))}</span><span class="proto-saved-date">${escape(parcelDateLine(parcel))}</span></span><span class="proto-saved-chevron">${app.icon(open ? "chevron-up" : "chevron-down")}</span></button>
          <div class="proto-saved-actions" id="proto-saved-actions-${id}" ${open ? "" : "hidden"}><div class="proto-saved-group">${button("view-parcel", "ดูแปลง", "map-location-dot", "primary")}${button("open-details", "รายละเอียด", "circle-info")}</div><div class="proto-saved-group">${button("edit-info", "แก้ไขข้อมูล", "pen-to-square")}${button("edit-boundary", "แก้ไขขอบเขต", "draw")}</div><div class="proto-saved-group proto-saved-secondary">${button("reanalyze", "วิเคราะห์ใหม่", "rotate-right")}${button("delete-parcel", "ลบ", "trash-can", "danger-quiet")}</div></div></article>`;
      }).join("");
    }

    function openParcelList() {
      listSearch = "";
      if (!parcelById(expandedCardId)) expandedCardId = null;
      app.openOverlay("แปลงของฉัน", `<div class="proto-saved-list"><input type="search" class="proto-saved-search" name="parcel-search" placeholder="ค้นหาแปลง" aria-label="ค้นหาแปลง"><div data-saved-cards>${parcelCards()}</div></div>`);
      document.querySelector("#proto-overlay .proto-saved-search")?.addEventListener("input", (event) => {
        listSearch = event.target.value;
        refreshCards();
      });
    }

    function refreshCards() {
      const box = document.querySelector("#proto-overlay [data-saved-cards]");
      if (box) box.innerHTML = parcelCards();
    }

    const fileCache = {};
    let analysisToken = 0;
    const ANALYSIS_FILES = {
      tambon: "data/layers/tambon.geojson",
      basin: "data/layers/basin_main.geojson",
      subBasin: "data/layers/sub_basin_display.geojson",
      rice: "data/layers/rice_potential_display.geojson",
      maize: "data/layers/maize_potential_display.geojson",
      stream: "data/layers/stream_display.geojson",
      canal: "data/layers/irrigation_canal.geojson",
    };
    const SAMPLE_SOIL = {
      S1: { series: "ชุดดินตัวอย่าง (ที่ลุ่ม)", texture: "ดินร่วนเหนียว", drainage: "ระบายน้ำค่อนข้างเลว" },
      S2: { series: "ชุดดินตัวอย่าง (ที่ราบ)", texture: "ดินร่วน", drainage: "ระบายน้ำปานกลาง" },
      S3: { series: "ชุดดินตัวอย่าง (ที่ดอน)", texture: "ดินร่วนปนทราย", drainage: "ระบายน้ำดี" },
      N: { series: "ชุดดินตัวอย่าง (ที่ลาดชัน)", texture: "ดินร่วนปนกรวด", drainage: "ระบายน้ำดีมาก" },
    };

    function loadFile(url) {
      if (!fileCache[url]) {
        fileCache[url] = fetch(url).then((response) => {
          if (!response.ok) throw new Error("file unavailable");
          return response.json();
        }).catch((error) => { delete fileCache[url]; throw error; });
      }
      return fileCache[url];
    }

    function resultCard(title, rows, note = "") {
      return `<section class="proto-result-card"><h3>${escape(title)}</h3><dl>${rows.map(([label, value]) => `<div><dt>${escape(label)}</dt><dd>${escape(value)}</dd></div>`).join("")}</dl>${note ? `<p class="proto-map-detail-demo">${escape(note)}</p>` : ""}</section>`;
    }

    async function openAnalysis(id) {
      const parcel = parcelById(id);
      if (!parcel) return;
      const token = ++analysisToken;
      app.openOverlay(`ผลวิเคราะห์ ${parcel.name}`, `<div class="proto-analysis" data-map-analysis="${escape(id)}"><p class="proto-analysis-loading" role="status">กำลังวิเคราะห์จากแผนที่… ครั้งแรกอาจใช้เวลาสักครู่</p></div>`, { footer: `<button type="button" class="proto-button proto-button-neutral" data-map-action="back-to-list">กลับไปแปลงของฉัน</button>` });
      const [lat, lon] = app.parcels.centroid(parcel.polygon || []);
      const point = [lon, lat];
      const got = {};
      for (const [key, url] of Object.entries(ANALYSIS_FILES)) {
        try { got[key] = (await loadFile(url)).features || []; } catch { got[key] = null; }
        if (token !== analysisToken) return;
      }
      const failed = "โหลดข้อมูลไม่สำเร็จ";
      const at = (key, read) => got[key] === null ? failed : (read(app.parcels.featureAt(got[key], point)?.properties) || "ไม่มีข้อมูล");
      const suit = (key) => {
        if (got[key] === null) return { text: failed, code: null };
        const code = String(app.parcels.featureAt(got[key], point)?.properties?.suitabilit || "").trim().toUpperCase();
        const label = suitability.find((item) => item[0] === code)?.[2];
        return { text: label ? `${code} · ${label} (กลางแปลง)` : "ไม่มีข้อมูล", code: label ? code : null };
      };
      const near = (key, nameOf) => {
        if (got[key] === null) return [failed, failed];
        const found = app.parcels.nearestLine(got[key], point);
        if (!found) return ["ไม่มีข้อมูล", "ไม่มีข้อมูล"];
        const metres = Math.round(found.distanceM / 10) * 10;
        return [nameOf(found.feature.properties || {}) || "ไม่มีชื่อ", metres >= 1000 ? `${app.thaiNumber(metres / 1000, 1)} กม.` : `${app.thaiNumber(metres)} ม.`];
      };
      const rice = suit("rice");
      const maize = suit("maize");
      const cropCode = (parcel.crop === "maize" ? maize : rice).code;
      const soil = parcel.soil ? { series: parcel.soil.series, texture: parcel.soil.texture, drainage: parcel.soil.drainage } : (SAMPLE_SOIL[cropCode] || SAMPLE_SOIL.S2);
      const target = app.parcelState(id);
      target.analysis = { soil, at: new Date().toISOString() };
      app.save();
      const [streamName, streamDistance] = near("stream", (p) => p.STR_NAME_T);
      const [canalName, canalDistance] = near("canal", (p) => p.str_name_t);
      const water = (target.water?.sources || []).map((key) => ({ rain: "น้ำฝน", irrigation: "ระบบชลประทาน", surface: "แม่น้ำ / ลำห้วย / คลองธรรมชาติ", pond: "สระ / บ่อกักเก็บน้ำ" }[key] || key)).join(" · ") || "ยังไม่ได้บอก";
      const html = resultCard("ข้อมูลพื้นที่แปลง", [
        ["ชื่อแปลง", parcel.name], ["การใช้น้ำในแปลง", water], ["พื้นที่", areaText(parcel)],
        ["พิกัดแปลง", `${lat.toFixed(5)}, ${lon.toFixed(5)}`],
        ["ตำบล", at("tambon", (p) => p?.tambon)], ["อำเภอ", at("tambon", (p) => p?.amphoe)],
        ["ลุ่มน้ำหลัก", at("basin", (p) => p?.basin_name)], ["ลุ่มน้ำย่อย", at("subBasin", (p) => p?.sub_basi_1)],
      ]) + resultCard("ความเหมาะสมของที่ดิน", [["ข้าว", rice.text], ["ข้าวโพด", maize.text]], "แหล่งข้อมูล: กรมพัฒนาที่ดิน")
        + resultCard("ข้อมูลดิน", [["ชุดดิน", soil.series], ["เนื้อดิน", soil.texture], ["การระบายน้ำ", soil.drainage]], "ตัวอย่าง · แอปจริงดึงจากชุดดิน กรมพัฒนาที่ดิน")
        + resultCard("ข้อมูลน้ำ", [["ลำน้ำใกล้ที่สุด", streamName], ["ระยะห่างลำน้ำ", streamDistance], ["คลองชลประทานใกล้ที่สุด", canalName], ["ระยะห่างคลอง", canalDistance]], "ระยะเป็นเส้นตรงจากกลางแปลง")
        + `<p class="proto-hint">แอปจริงมีเพิ่ม: ประวัติภัย อากาศ และรูปแปลง</p>`;
      const box = document.querySelector(`#proto-overlay [data-map-analysis="${id}"]`);
      if (box) box.innerHTML = html;
    }

    function openEditInfo(id) {
      const parcel = parcelById(id);
      if (!parcel) return;
      const cycle = app.parcelState(id).cycle || {};
      const canDate = ["planted", "harvested"].includes(cycle.status);
      const crops = [{ id: "rice", label: "ข้าว" }, { id: "maize", label: "ข้าวโพด" }];
      const varieties = Object.entries(app.data.varieties).filter(([, variety]) => variety.crop === parcel.crop);
      const body = `<div class="proto-map-draw-form" data-map-edit-info="${escape(id)}"><label class="proto-field">ชื่อแปลง<input name="edit-name" value="${escape(parcel.name)}" required></label><fieldset class="proto-map-draw-crops"><legend>ชนิดพืช</legend>${crops.map((item) => `<label class="proto-map-crop-choice"><input type="radio" name="draw-parcel-crop" value="${item.id}" ${parcel.crop === item.id ? "checked" : ""}>${item.label}</label>`).join("")}</fieldset><label class="proto-field">พันธุ์<select name="draw-parcel-variety">${varieties.map(([vid, variety]) => `<option value="${escape(vid)}" ${vid === parcel.varietyId ? "selected" : ""}>${escape(variety.name)}</option>`).join("")}</select></label>${canDate ? `<label class="proto-field">วันที่ปลูก<input type="date" name="edit-planted" value="${escape(cycle.plantedDate || "")}"></label>` : `<p class="proto-hint">วันที่ปลูก: ยังไม่ได้ปลูก · ยืนยันวันปลูกได้ในแผนปลูก</p>`}<label class="proto-field">หมายเหตุ<textarea name="edit-note" placeholder="ถ้ามี">${escape(parcel.note || "")}</textarea></label><p class="proto-map-detail-demo">บันทึกในต้นแบบบนเครื่องนี้เท่านั้น</p></div>`;
      app.openOverlay("แก้ไขข้อมูลแปลง", body, { footer: `<button type="button" class="proto-button proto-button-neutral" data-map-action="back-to-list">ยกเลิก</button><button type="button" class="proto-button proto-button-primary" data-map-action="save-info" data-parcel-id="${escape(id)}">บันทึกแก้ไข</button>` });
      document.querySelectorAll('#proto-overlay [name="draw-parcel-crop"]').forEach((input) => input.addEventListener("change", onDrawCropChanged));
    }

    function saveInfo(id) {
      const form = document.querySelector("#proto-overlay [data-map-edit-info]");
      const parcel = parcelById(id);
      if (!form || !parcel) return;
      const name = form.querySelector('[name="edit-name"]').value.trim();
      if (!name) return app.showToast("กรอกชื่อแปลงก่อนบันทึก");
      const crop = form.querySelector('[name="draw-parcel-crop"]:checked')?.value || parcel.crop;
      const varietyId = form.querySelector('[name="draw-parcel-variety"]')?.value || parcel.varietyId;
      const commodityId = crop === parcel.crop ? parcel.commodityId : crop === "maize" ? "maize_feed" : "rice_jasmine";
      const note = form.querySelector('[name="edit-note"]').value.trim();
      const info = { name, crop, varietyId, commodityId, note };
      if (parcel.user) Object.assign(state().userParcels.find((item) => item.id === id), info);
      else app.parcelState(id).info = info;
      const planted = form.querySelector('[name="edit-planted"]')?.value;
      if (planted) app.parcelState(id).cycle.plantedDate = planted;
      app.save();
      expandedCardId = id;
      openParcelList();
      app.showToast("บันทึกแก้ไขแล้ว (เก็บในเครื่องนี้)");
    }

    function onMapAction(event) {
      const button = event.target.closest("[data-map-action]");
      if (!button) return;
      const action = button.dataset.mapAction;
      const id = button.dataset.parcelId;
      if (action === "zoom-in") map?.zoomIn();
      else if (action === "zoom-out") map?.zoomOut();
      else if (action === "layers") toggleDrawer();
      else if (action === "parcel-menu") { parcelMenuOpen = !parcelMenuOpen; drawerOpen = false; render(host); }
      else if (action === "start-draw") { openParcelId = null; parcelMenuOpen = false; drawing = { editId: null, points: [], details: null }; app.go("#map/draw"); }
      else if (action === "my-parcels") { parcelMenuOpen = false; openParcelList(); }
      else if (action === "locate") {
        const parcel = parcelById(state().selectedParcelId);
        if (parcel && map) map.setView(app.parcels.centroid(parcel.polygon), Math.max(16, map.getZoom()));
        app.showToast("แสดงตำแหน่งแปลงที่เลือก");
      } else if (action === "toggle-layer") toggleLayer(button.dataset.layerId);
      else if (action === "open-plan") { openParcelId = null; app.go(`#plan/${encodeURIComponent(id)}`); }
      else if (action === "toggle-card") { expandedCardId = expandedCardId === id ? null : id; refreshCards(); }
      else if (action === "view-parcel") {
        state().selectedParcelId = id;
        openParcelId = null;
        expandedCardId = id;
        app.closeOverlay();
        app.save();
        app.render();
        const parcel = parcelById(id);
        if (parcel && map) map.fitBounds(leafletPoints(parcel), { padding: [40, 40], maxZoom: 17 });
      } else if (action === "edit-info") openEditInfo(id);
      else if (action === "save-info") saveInfo(id);
      else if (action === "back-to-list") openParcelList();
      else if (action === "reanalyze") openAnalysis(id);
      else if (action === "open-details" || action === "select-parcel") {
        state().selectedParcelId = id;
        openParcelId = id;
        app.closeOverlay();
        app.save();
        app.render();
      } else if (action === "edit-boundary") {
        const parcel = parcelById(id);
        openParcelId = null;
        drawing = { editId: id, points: (parcel?.polygon || []).map((point) => [...point]), details: null };
        app.closeOverlay();
        app.go("#map/draw");
      } else if (action === "delete-parcel") deleteConfirm(id);
      else if (action === "confirm-delete") deleteParcel(id);
      else if (action === "keep-parcel") app.closeOverlay();
      else if (action === "keep-drawing") { pendingDrawRoute = null; app.closeOverlay(); app.go("#map/draw"); }
      else if (action === "cancel-details") { app.closeOverlay(); app.setTabBarHidden(true); }
      else if (action === "discard-drawing") cancelDraw();
      else if (action === "add-point") addPoint();
      else if (action === "undo-point") undoPoint();
      else if (action === "finish-draw") finishDraw();
      else if (action === "draw-help") showHelp();
      else if (action === "cancel-draw") requestCancelDraw();
      else if (action === "save-draw") saveDraw();
    }

    function onDocumentClick(event) {
      if (!event.target.closest("#proto-app, #proto-overlay")) return;
      if (event.target.closest('#proto-overlay [data-proto-action="close-sheet"], #proto-overlay [data-proto-action="close-overlay"]')) {
        openParcelId = null;
      }
    }

    function cancelDrawIfNeeded(nextRoute) {
      pendingDrawRoute = nextRoute || "#map";
      return requestCancelDraw();
    }
    document.addEventListener("click", onMapAction);
    document.addEventListener("click", onDocumentClick, true);

    return {
      render,
      destroy,
      startDraw,
      cancelDrawIfNeeded,
      openParcelSheet,
    };
  }

  root.ProtoMap = { create };
})(window);
