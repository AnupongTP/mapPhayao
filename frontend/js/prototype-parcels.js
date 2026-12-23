(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.ProtoParcels = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const EARTH_RADIUS = 6378137;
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

  // "277" alone means nothing on screen: say it is a variety.
  function varietyText(name) {
    const text = String(name || "").trim();
    return !text || /^(พันธุ์|ไม่)/.test(text) ? text : `พันธุ์ ${text}`;
  }

  function nextAction(parcelState = {}, stage = 0, today = new Date()) {
    const cycle = parcelState.cycle || parcelState;
    const water = parcelState.water || cycle.water || {};
    if (!water.confirmed && !water.confirmedAt) return { id: "confirmWater", label: "ตอบเรื่องน้ำ" };
    if (cycle.status === "harvested") return { id: "newCycle", label: "เริ่มรอบใหม่" };
    if (cycle.status !== "planted" && !cycle.plan) return { id: "choosePlan", label: "เลือกวันปลูก" };
    if (cycle.status === "planned" && !cycle.plantedDate) return { id: "confirmPlanting", label: "ใส่วันปลูกจริง" };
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

  function readActivity(input = {}, activityTypes = []) {
    const allowed = activityTypes.map((item) => typeof item === "string" ? item : item.id);
    if (!allowed.includes(input.type)) return { error: "เลือกประเภทงานก่อน" };
    const date = String(input.date || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(`${date}T00:00:00`).getTime())) return { error: "เลือกวันที่ให้ถูกต้อง" };
    const costBaht = input.costBaht === "" || input.costBaht == null ? null : Number(input.costBaht);
    if (costBaht !== null && (!Number.isFinite(costBaht) || costBaht < 0)) return { error: "ค่าใช้จ่ายต้องไม่ติดลบ" };
    return { activity: { type: input.type, date, note: String(input.note || "").trim(), costBaht } };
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

  return Object.freeze({ distinctPoints, polygonAreaM2, raiParts, raiText, centroid, liveKey, varietyText, nextAction, needsAction, orderParcelList, readActivity, surveyComplete, surveySummary });
});
