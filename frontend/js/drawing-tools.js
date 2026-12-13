(function (root, factory) {
  const tools = factory();
  if (typeof module === "object" && module.exports) module.exports = tools;
  else root.MapDrawingTools = tools;
})(typeof window === "undefined" ? globalThis : window, function () {
  function samePoint(a, b) {
    return Boolean(a && b && Math.abs(a.lat - b.lat) < 1e-9 && Math.abs(a.lng - b.lng) < 1e-9);
  }

  function canFinish(points) {
    return points.length >= 4 && points.every((point, i) =>
      Number.isFinite(point.lat) && Number.isFinite(point.lng) &&
      !points.slice(0, i).some((previous) => samePoint(point, previous)));
  }

  function snapFirst(map, points, center, tolerance = 16) {
    if (!points.length) return null;
    const first = map.latLngToContainerPoint(points[0]);
    const target = map.latLngToContainerPoint(center);
    return Math.hypot(first.x - target.x, first.y - target.y) <= tolerance ? points[0] : null;
  }

  // A local display-only point inside a simple ring. Backend ST_PointOnSurface
  // remains authoritative once analysis is available. A bounding-box center can
  // lie outside a concave parcel, so select an interior scan-line interval.
  function interiorPoint(ring) {
    if (!Array.isArray(ring) || ring.length < 3) return null;
    const levels = [...new Set(ring.map((p) => p.lat))].sort((a, b) => a - b);
    const candidates = [(levels[0] + levels.at(-1)) / 2];
    for (let i = 1; i < levels.length; i++) candidates.push((levels[i - 1] + levels[i]) / 2);
    for (const lat of candidates) {
      const crossings = [];
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        if ((a.lat > lat) !== (b.lat > lat)) {
          crossings.push(a.lng + (lat - a.lat) * (b.lng - a.lng) / (b.lat - a.lat));
        }
      }
      crossings.sort((a, b) => a - b);
      let best = null;
      for (let i = 1; i < crossings.length; i += 2) {
        const width = crossings[i] - crossings[i - 1];
        if (width > 0 && (!best || width > best.width)) {
          best = { lat, lng: (crossings[i] + crossings[i - 1]) / 2, width };
        }
      }
      if (best) return { lat: best.lat, lng: best.lng };
    }
    return null;
  }

  function createStartupGuard() {
    let cancelled = false;
    return { cancel() { cancelled = true; }, accepts() { return !cancelled; } };
  }

  return { samePoint, canFinish, snapFirst, interiorPoint, createStartupGuard };
});
