(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.ProtoParcels = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const EARTH_RADIUS = 6378137;
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const radians = (value) => Number(value) * Math.PI / 180;

  function distanceMeters(a, b) {
    const lat1 = radians(a[0]);
    const lat2 = radians(b[0]);
    const dLat = lat2 - lat1;
    const dLon = radians(b[1] - a[1]);
    const haversine = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 2 * EARTH_RADIUS * Math.asin(Math.min(1, Math.sqrt(haversine)));
  }

  function distinctPoints(points = []) {
    const result = [];
    for (const point of points) {
      if (!Array.isArray(point) || point.length < 2 || !point.every(Number.isFinite)) continue;
      if (!result.some((existing) => distanceMeters(existing, point) <= 0.5)) result.push([Number(point[0]), Number(point[1])]);
    }
    return result;
  }

  function polygonAreaM2(points = []) {
    const vertices = distinctPoints(points);
    if (vertices.length < 3) return 0;
    let sum = 0;
    for (let index = 0; index < vertices.length; index += 1) {
      const [lat1, lon1] = vertices[index];
      const [lat2, lon2] = vertices[(index + 1) % vertices.length];
      sum += radians(lon2 - lon1) * (2 + Math.sin(radians(lat1)) + Math.sin(radians(lat2)));
    }
    return Math.abs(sum * EARTH_RADIUS * EARTH_RADIUS / 2);
  }

  function orientation(a, b, c) {
    return (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]);
  }

  function onSegment(a, b, p) {
    const epsilon = 1e-12;
    return Math.min(a[0], b[0]) - epsilon <= p[0] && p[0] <= Math.max(a[0], b[0]) + epsilon
      && Math.min(a[1], b[1]) - epsilon <= p[1] && p[1] <= Math.max(a[1], b[1]) + epsilon;
  }

  function segmentsIntersect(a, b, c, d) {
    const abC = orientation(a, b, c);
    const abD = orientation(a, b, d);
    const cdA = orientation(c, d, a);
    const cdB = orientation(c, d, b);
    if (((abC > 0 && abD < 0) || (abC < 0 && abD > 0)) && ((cdA > 0 && cdB < 0) || (cdA < 0 && cdB > 0))) return true;
    return (Math.abs(abC) < 1e-12 && onSegment(a, b, c))
      || (Math.abs(abD) < 1e-12 && onSegment(a, b, d))
      || (Math.abs(cdA) < 1e-12 && onSegment(c, d, a))
      || (Math.abs(cdB) < 1e-12 && onSegment(c, d, b));
  }

  function isSelfCrossing(points = []) {
    const vertices = distinctPoints(points);
    const count = vertices.length;
    if (count < 4) return false;
    for (let first = 0; first < count; first += 1) {
      const firstNext = (first + 1) % count;
      for (let second = first + 1; second < count; second += 1) {
        const secondNext = (second + 1) % count;
        if (first === second || firstNext === second || secondNext === first) continue;
        if (segmentsIntersect(vertices[first], vertices[firstNext], vertices[second], vertices[secondNext])) return true;
      }
    }
    return false;
  }

  function drawValidity(points = []) {
    const vertices = distinctPoints(points);
    if (vertices.length < 4) return { ok: false, reason: "ต้องมีอย่างน้อย 4 จุดไม่ซ้ำ" };
    if (isSelfCrossing(vertices)) return { ok: false, reason: "เส้นขอบตัดกัน ลองย้อนจุด" };
    if (polygonAreaM2(vertices) < 16) return { ok: false, reason: "พื้นที่เล็กเกินไป" };
    return { ok: true, reason: null };
  }

  function raiParts(areaM2) {
    let remaining = Math.max(0, Number(areaM2) || 0);
    const rai = Math.floor(remaining / 1600);
    remaining -= rai * 1600;
    const ngan = Math.floor(remaining / 400);
    remaining -= ngan * 400;
    let wa = Math.round(remaining / 4);
    if (wa >= 100) {
      wa = 0;
      if (ngan === 3) return { rai: rai + 1, ngan: 0, wa: 0 };
      return { rai, ngan: ngan + 1, wa: 0 };
    }
    return { rai, ngan, wa };
  }

  function raiText(areaM2) {
    const parts = raiParts(areaM2);
    if (!parts.rai && !parts.ngan && !parts.wa) return "0 ตร.วา";
    return [parts.rai && parts.rai + " ไร่", parts.ngan && parts.ngan + " งาน", parts.wa && parts.wa + " ตร.วา"].filter(Boolean).join(" ");
  }

  function centroid(points = []) {
    const vertices = distinctPoints(points);
    if (vertices.length < 3) {
      const divisor = Math.max(1, vertices.length);
      return [vertices.reduce((sum, point) => sum + point[0], 0) / divisor, vertices.reduce((sum, point) => sum + point[1], 0) / divisor];
    }
    let twiceArea = 0;
    let latSum = 0;
    let lonSum = 0;
    for (let index = 0; index < vertices.length; index += 1) {
      const [latA, lonA] = vertices[index];
      const [latB, lonB] = vertices[(index + 1) % vertices.length];
      const cross = lonA * latB - lonB * latA;
      twiceArea += cross;
      lonSum += (lonA + lonB) * cross;
      latSum += (latA + latB) * cross;
    }
    if (Math.abs(twiceArea) < 1e-16) return [vertices.reduce((sum, point) => sum + point[0], 0) / vertices.length, vertices.reduce((sum, point) => sum + point[1], 0) / vertices.length];
    return [latSum / (3 * twiceArea), lonSum / (3 * twiceArea)];
  }

  function liveKey(lat, lon) {
    return Number(lat).toFixed(1) + "," + Number(lon).toFixed(1);
  }

  function nextParcelName(existingNames = []) {
    const used = new Set(existingNames.map((name) => {
      const match = String(name).match(/^แปลงที่\s+(\d+)$/);
      return match ? Number(match[1]) : null;
    }).filter(Number.isInteger));
    let number = 1;
    while (used.has(number)) number += 1;
    return "แปลงที่ " + number;
  }

  function allParcels(state = {}, data = {}) {
    const demo = (data.parcels || []).map((parcel) => ({
      ...parcel,
      areaM2: Number(parcel.areaM2) || Number(parcel.areaRai || 0) * 1600,
      areaText: parcel.areaText || raiText(Number(parcel.areaRai || 0) * 1600),
      user: false,
    }));
    const user = (state.userParcels || []).map((parcel) => {
      const points = parcel.points || parcel.polygon || [];
      const area = Number(parcel.areaM2 ?? parcel.area_m2) || polygonAreaM2(points);
      return { ...parcel, polygon: points, areaM2: area, areaText: parcel.areaText || raiText(area), user: true };
    });
    const deleted = new Set(state.deletedParcelIds || []);
    const info = (id) => {
      const saved = state.parcels?.[id]?.info || {};
      const out = {};
      for (const key of ["name", "crop", "varietyId", "commodityId", "note"]) if (saved[key] !== undefined && saved[key] !== "") out[key] = saved[key];
      if (saved.note === "") out.note = "";
      return out;
    };
    return [...demo, ...user].filter((parcel) => !deleted.has(parcel.id)).map((parcel) => ({ ...parcel, ...info(parcel.id) }));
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

  function featureAt(features = [], point) {
    return features.find((feature) => {
      const geometry = feature?.geometry;
      const polygons = geometry?.type === "Polygon" ? [geometry.coordinates] : geometry?.type === "MultiPolygon" ? geometry.coordinates : [];
      return polygons.some((polygon) => pointInRing(point, polygon[0] || []) && !polygon.slice(1).some((hole) => pointInRing(point, hole)));
    }) || null;
  }

  function nearestLine(features = [], point) {
    const [lon0, lat0] = point;
    const kx = 111320 * Math.cos(radians(lat0));
    const ky = 110540;
    const xy = ([lon, lat]) => [(lon - lon0) * kx, (lat - lat0) * ky];
    let best = null;
    for (const feature of features) {
      const geometry = feature?.geometry;
      const lines = geometry?.type === "LineString" ? [geometry.coordinates] : geometry?.type === "MultiLineString" ? geometry.coordinates : [];
      for (const line of lines) {
        for (let i = 0; i < line.length; i += 1) {
          const a = xy(line[i]);
          const b = xy(line[i + 1] || line[i]);
          const dx = b[0] - a[0]; const dy = b[1] - a[1];
          const len = dx * dx + dy * dy;
          const t = len ? Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / len)) : 0;
          const d = Math.hypot(a[0] + t * dx, a[1] + t * dy);
          if (!best || d < best.distanceM) best = { feature, distanceM: d };
        }
      }
    }
    return best;
  }

  function nextAction(parcelState = {}, stage = 0, today = new Date()) {
    const cycle = parcelState.cycle || parcelState;
    const water = parcelState.water || cycle.water || {};
    if (!water.confirmed) return { id: "confirmWater", label: "ยืนยันน้ำ" };
    if (cycle.status === "harvested") return { id: "newCycle", label: "เริ่มรอบใหม่" };
    if (!cycle.plan) return { id: "choosePlan", label: "เลือกวันปลูก" };
    if (cycle.status === "planned" && !cycle.plantedDate) return { id: "confirmPlanting", label: "ยืนยันวันปลูกจริง" };
    if (cycle.status === "planted") {
      const todayText = today instanceof Date ? today.toISOString().slice(0, 10) : String(today).slice(0, 10);
      const harvestText = cycle.harvestDate ? String(cycle.harvestDate).slice(0, 10) : "";
      const atHarvest = Number(stage) >= 4 || (harvestText && todayText >= harvestText);
      return atHarvest ? { id: "recordSale", label: "บันทึกผลผลิตและการขาย" } : { id: "logActivity", label: "บันทึกงานในแปลง" };
    }
    return { id: "choosePlan", label: "เลือกวันปลูก" };
  }

  function needsAction(parcelState, alerts = [], stage = 0, today = new Date()) {
    const id = nextAction(parcelState, stage, today).id;
    return ["confirmWater", "confirmPlanting", "recordSale"].includes(id) || alerts.some((alert) => alert.severity === "warning" || alert.level === "warning");
  }

  function orderParcelList(rows = []) {
    return [...rows].sort((a, b) => Number(Boolean(b.needs)) - Number(Boolean(a.needs)) || String(a.parcel && a.parcel.name || "").localeCompare(String(b.parcel && b.parcel.name || ""), "th"));
  }

  function addActivity(cycle = {}, input = {}, now = new Date(), activityTypes = ["fertilizer", "spray", "water", "weed", "other"]) {
    const allowed = activityTypes.map((item) => typeof item === "string" ? item : item.id);
    const date = input.date instanceof Date ? input.date : new Date(String(input.date || "") + "T00:00:00");
    if (!allowed.includes(input.type)) return { cycle, changed: false, error: "เลือกประเภทงานก่อน" };
    if (!input.date || Number.isNaN(date.getTime())) return { cycle, changed: false, error: "เลือกวันที่ให้ถูกต้อง" };
    const cost = input.costBaht === "" || input.costBaht == null ? undefined : Number(input.costBaht);
    if (cost !== undefined && (!Number.isFinite(cost) || cost < 0)) return { cycle, changed: false, error: "ค่าใช้จ่ายต้องไม่ติดลบ" };
    const previous = Array.isArray(cycle.activities) ? cycle.activities : [];
    const currentTime = new Date(now).getTime();
    const dateText = date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
    const last = previous[0];
    if (last && last.type === input.type && last.date === dateText && String(last.note || "") === String(input.note || "") && Math.abs(currentTime - new Date(last.createdAt).getTime()) <= 2000) {
      return { cycle, changed: false, error: null };
    }
    const entry = {
      id: "activity-" + currentTime + "-" + (previous.length + 1),
      type: input.type,
      date: dateText,
      note: String(input.note || "").trim(),
      ...(cost === undefined ? {} : { costBaht: cost }),
      createdAt: new Date(currentTime).toISOString(),
    };
    return { cycle: { ...clone(cycle), activities: [entry, ...previous] }, changed: true, error: null };
  }

  function surveyComplete(answers = {}, items = []) {
    return items.filter((item) => item.type === "rating").every((item) => {
      const value = answers[item.id];
      return value === "na" || (Number.isInteger(Number(value)) && Number(value) >= 1 && Number(value) <= 5);
    });
  }

  function surveySummary(answers = {}, items = []) {
    const values = items.filter((item) => item.type === "rating").map((item) => answers[item.id]).filter((value) => value !== undefined && value !== null && value !== "");
    const numeric = values.filter((value) => value !== "na").map(Number).filter(Number.isFinite);
    return { answered: values.filter((value) => value !== "na").length, na: values.filter((value) => value === "na").length, average: numeric.length ? Math.round(numeric.reduce((sum, value) => sum + value, 0) / numeric.length * 10) / 10 : null };
  }

  return Object.freeze({ distinctPoints, polygonAreaM2, isSelfCrossing, drawValidity, raiParts, raiText, centroid, liveKey, nextParcelName, allParcels, featureAt, nearestLine, nextAction, needsAction, orderParcelList, addActivity, surveyComplete, surveySummary });
});
