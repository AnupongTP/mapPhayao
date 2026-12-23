// The only link between the main app (login, real parcels) and the planning tabs.
(function (root, factory) {
  "use strict";
  const bridge = factory(root);
  if (typeof module !== "undefined" && module.exports) module.exports = bridge;
  if (root) root.ProtoBridge = bridge;
})(typeof window !== "undefined" ? window : globalThis, function (root) {
  "use strict";

  const CROPS = { rice: "rice", "ข้าว": "rice", maize: "maize", "ข้าวโพด": "maize" };
  const CROP_LABELS = { rice: "ข้าว", maize: "ข้าวโพด" };
  const parcelTools = () => root?.ProtoParcels || require("./prototype-parcels.js");
  const compact = (value) => String(value || "").toLowerCase().replace(/[\s\-–]/g, "");

  function matchVariety(name, crop, varieties) {
    const wanted = compact(name);
    if (!wanted || !crop) return null;
    return Object.keys(varieties).find((id) => varieties[id].crop === crop && compact(varieties[id].name) === wanted) || null;
  }

  function parcelPoint(parcel) {
    const { latitude, longitude } = parcel.representativePoint || {};
    if (Number.isFinite(latitude) && Number.isFinite(longitude)) return [latitude, longitude];
    const { type, coordinates } = parcel.geometry || {};
    const polygons = type === "MultiPolygon" ? coordinates : type === "Polygon" ? [coordinates] : [];
    const rings = polygons.map((polygon) => polygon[0].map(([lng, lat]) => [lat, lng]));
    if (!rings.length) return null;
    const tools = parcelTools();
    return tools.centroid(rings.reduce((best, ring) => (tools.polygonAreaM2(ring) > tools.polygonAreaM2(best) ? ring : best)));
  }

  function toTabParcel(parcel, varieties) {
    const crop = CROPS[String(parcel.cropType || "").trim()] || null;
    const areaM2 = Number(parcel.areaSqm) || 0;
    const varietyId = matchVariety(parcel.riceVariety, crop, varieties);
    return {
      id: parcel.id, name: parcel.parcelName || "แปลงไม่มีชื่อ", crop,
      cropLabel: CROP_LABELS[crop] || String(parcel.cropType || "").trim() || "ไม่ระบุพืช",
      varietyId, varietyName: String(parcel.riceVariety || "").trim(),
      areaM2, areaRai: Math.round(areaM2 / 16) / 100, areaText: parcelTools().raiText(areaM2),
      point: parcelPoint(parcel), note: parcel.note || "",
      water: { sources: [...(parcel.waterSources || [])], other: parcel.waterSourceOther || "" },
      plantingDate: /^\d{4}-\d{2}-\d{2}/.test(parcel.plantingDate || "") ? parcel.plantingDate.slice(0, 10) : null,
      commodityId: crop === "maize" ? "maize_feed" : varieties[varietyId]?.commodity || "rice_jasmine",
      method: crop === "maize" ? "หยอดเมล็ด" : "นาดำ",
    };
  }

  // A round answered "ปลูกแล้ว" follows later corrections of the parcel's own date.
  function effectivePlantedDate(tabParcel, cycle, today) {
    const parcelDate = tabParcel?.plantingDate;
    if (cycle?.status === "planted" && cycle.plantedDateSource === "parcel" && parcelDate && parcelDate <= today) return parcelDate;
    return cycle?.plantedDate || null;
  }

  let settled = false;
  let state = { login: "connecting", userId: null, parcels: [], stale: false };
  const getState = () => ({ ...state, parcels: state.parcels.slice() });

  function start({ onLoginSettled, onChange }) {
    const update = (values) => { state = { ...state, ...values }; onChange(getState()); };
    root.addEventListener("map-parcels-changed", (event) => {
      const status = event.detail?.status;
      // While LINE is still connecting the map page also reports "signed-out"; settle() decides then.
      if (status === "signed-out" && !settled) return undefined;
      if (status === "signed-out") return update({ login: "signed-out", userId: null, parcels: [], stale: false });
      const userId = root.MapUserProfile?.getVerifiedSnapshot?.()?.userId || null;
      const sameUser = userId === state.userId;
      if (status === "failed") return update({ login: "signed-in", userId, parcels: sameUser ? state.parcels : [], stale: true });
      return update({ login: "signed-in", userId, stale: status === "loaded" ? false : state.stale,
        parcels: root.MapParcelManagement.getParcels().map((parcel) => toTabParcel(parcel, root.ProtoData.varieties)) });
    });
    const mode = root.MapLiffMode;
    const settle = () => {
      settled = true;
      if (!mode?.isReady?.() || !mode.isEnabled()) state = { ...state, login: "signed-out" };
      onLoginSettled(getState());
    };
    if (!mode || (!mode.isEnabled() && !mode.isLocalDevCandidate?.())) return settle();
    return mode.initialize().then(settle, () => { settled = true; state = { ...state, login: "signed-out" }; onLoginSettled(getState()); });
  }

  return { toTabParcel, matchVariety, effectivePlantedDate, start, getState };
});
