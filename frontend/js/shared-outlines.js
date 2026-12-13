(function (window) {
  function start(map) {
    const layer = window.L.geoJSON(null, { interactive: false,
      style: { color: "#b6d8c6", weight: 2, opacity: 0.8, dashArray: "6 5", fillOpacity: 0.04 } }).addTo(map);
    let timer, request, revision = 0;
    const invalidate = () => { revision++; request?.abort(); window.clearTimeout(timer); };
    const load = () => {
      invalidate();
      const token = revision;
      const bounds = map.getBounds();
      const bbox = [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()];
      if (bbox[2] - bbox[0] > 1 || bbox[3] - bbox[1] > 1) { layer.clearLayers(); return; }
      timer = window.setTimeout(async () => {
        request = new AbortController();
        try {
          const result = await window.MapApi.getNearbyOutlines(bbox.join(","), { signal: request.signal });
          if (token !== revision) return;
          layer.clearLayers(); layer.addData(result);
          layer.bringToBack();
        } catch (error) {
          if (token === revision) {
            layer.clearLayers();
            if (error.name !== "AbortError") window.console?.warn("shared-outlines-unavailable");
          }
        }
      }, 300);
    };
    map.on("movestart", invalidate);
    map.on("moveend", load);
    window.addEventListener("pagehide", () => { invalidate(); layer.clearLayers(); }, { once: true });
    load();
  }
  window.MapSharedOutlines = { start };
})(window);
