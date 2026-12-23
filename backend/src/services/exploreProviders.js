// Outside data for the explore panel: soil moisture, reservoirs, shared water sources and national crop prices.
const { createSourceCache } = require("./exploreCache");

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const SOURCES = Object.freeze({
  soilMoisture: "NASA POWER",
  reservoir: "กรมชลประทาน ผ่าน ThaiWater",
  waterSource: "ฐานข้อมูลแหล่งน้ำพะเยา",
  prices: "สศก.",
});
const DAM_URL = "https://api-v3.thaiwater.net/api/v1/thaiwater30/analyst/dam";
const DAM_PROVINCES = new Set(["56", "57"]);
const DAM_MAX_AGE_DAYS = 7;
const WATER_SHEET_URL = "https://docs.google.com/spreadsheets/d/1RAUVbsGrTmFx1HBDIiu1sPqz04QQoOlKZOybPGG__rU/gviz/tq";
// Shared places only; ponds and wells are mostly private.
const WATER_TYPES = Object.freeze(["ฝาย", "ห้วย/คลอง", "ประตูน้ำ", "อ่างเก็บน้ำ", "ลำน้ำ/แม่น้ำ", "สถานีสูบน้ำไฟฟ้า"]);
const WATER_COLUMNS = "XY,WaterName,WaterType,Problem";
// Only these four columns are ever requested: the sheet also holds owners and contacts.
const WATER_QUERY = `select C,F,I,Q where ${WATER_TYPES.map((type) => `I='${type}'`).join(" or ")}`;
const WATER_MAX_KM = 3;
const MOISTURE_WINDOW_DAYS = 365;
const MOISTURE_MIN_DAYS = 180;
const PRICE_PRODUCTS = Object.freeze({
  riceJasmine: "ข้าวเปลือกเจ้าหอมมะลิ ความชื้น 15",
  riceWhite: "ข้าวเปลือกเจ้า ความชื้น 15",
  maizeFeed: "ข้าวโพดเลี้ยงสัตว์เมล็ด ความชื้น 14.5%",
});

function providerError(code) {
  const error = new Error(`Explore provider failed: ${code}`);
  error.code = code;
  return error;
}

function toNumber(value) {
  if (typeof value !== "number" && (typeof value !== "string" || value.trim() === "")) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

// Calendar day in Thailand, as YYYY-MM-DD.
function bangkokDay(timestamp) {
  return new Date(timestamp + 7 * HOUR_MS).toISOString().slice(0, 10);
}

function monthsBefore(day, months) {
  const [year, month, date] = day.split("-").map(Number);
  const lastDate = new Date(Date.UTC(year, month - months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 - months, Math.min(date, lastDate))).toISOString().slice(0, 10);
}

function daysBetween(earlier, later) {
  return Math.round((Date.parse(later) - Date.parse(earlier)) / DAY_MS);
}

function distanceKm(from, to) {
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const dLat = radians(to.lat - from.latitude);
  const dLng = radians(to.lng - from.longitude);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(from.latitude)) * Math.cos(radians(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

function parseSoilMoisture(body) {
  const series = body?.properties?.parameter?.GWETTOP;
  if (!series || typeof series !== "object" || Object.keys(series).length === 0) throw providerError("PAYLOAD");
  const days = Object.entries(series)
    .filter(([key, value]) => /^\d{8}$/.test(key) && typeof value === "number" && Number.isFinite(value) && value >= 0)
    .map(([key, value]) => ({ date: `${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6)}`, value }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const latest = days.at(-1);
  if (!latest) return { status: "NO_DATA", source: SOURCES.soilMoisture };

  const values = days
    .filter((day) => daysBetween(day.date, latest.date) < MOISTURE_WINDOW_DAYS)
    .map((day) => day.value);
  let level = null;
  if (values.length >= MOISTURE_MIN_DAYS) {
    const min = Math.min(...values);
    const max = Math.max(...values);
    const position = max > min ? (latest.value - min) / (max - min) : 0.5;
    level = position < 1 / 3 ? "DRY" : position > 2 / 3 ? "WET" : "NORMAL";
  }
  return {
    status: "AVAILABLE",
    percent: Math.round(latest.value * 100),
    level,
    asOf: latest.date,
    source: SOURCES.soilMoisture,
  };
}

function parseDams(body) {
  const rows = body?.data?.dam_medium;
  if (!Array.isArray(rows) ||
    !rows.some((row) => row?.geocode?.province_code && row.dam && "dam_storage_percent" in row)) {
    throw providerError("PAYLOAD");
  }
  return rows.flatMap((row) => {
    const dam = {
      name: row?.dam?.dam_name?.th,
      percentFull: toNumber(row?.dam_storage_percent),
      lat: toNumber(row?.dam?.dam_lat),
      lng: toNumber(row?.dam?.dam_long),
      asOf: String(row?.dam_date ?? "").slice(0, 10),
    };
    const usable = DAM_PROVINCES.has(String(row?.geocode?.province_code)) &&
      typeof dam.name === "string" && dam.name.trim() !== "" &&
      dam.percentFull !== null && dam.percentFull >= 0 && dam.lat !== null && dam.lng !== null &&
      /^\d{4}-\d{2}-\d{2}$/.test(dam.asOf);
    return usable ? [dam] : [];
  });
}

// Google wraps the JSON answer in a script call.
function parseWaterSources(text) {
  let table;
  try {
    table = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)).table;
  } catch {
    throw providerError("PAYLOAD");
  }
  // A renamed tab makes Google answer with the first tab, so the columns are checked.
  if (table?.cols?.map((column) => column.label).join() !== WATER_COLUMNS || !table.rows?.length) {
    throw providerError("PAYLOAD");
  }
  return table.rows.flatMap((row) => {
    const [position, rawName, type, problem] = row.c.map((cell) => String(cell?.v ?? ""));
    const [lat, lng] = position.split(",").map(toNumber);
    const usable = WATER_TYPES.includes(type) && lat > 18.7 && lat < 19.8 && lng > 99.6 && lng < 100.7 &&
      !problem.includes("ไม่มีน้ำ") && !/ทดสอบ|เทส|น้ำเสีย/.test(rawName);
    if (!usable) return [];
    const name = rawName.replace(/\s+/g, " ").replaceAll("เเ", "แ").replace(/^[\s-]+|[\s-]+$/g, "");
    // A person's name or a phone number is never passed on ("นายก" is an office).
    const personal = /นาย(?!ก)|นางสาว|น\.\s?ส\.|\d{7,}|0\d{1,2}-\d/.test(name);
    return [{ name: personal ? "" : name, type, lat, lng }];
  });
}

function parsePrice(body) {
  const rows = Array.isArray(body?.data) ? body.data : [];
  const latest = rows
    .map((row) => {
      const value = toNumber(row?.value);
      return {
        value: value !== null && /กก/.test(String(row?.unit ?? "")) ? Math.round(value * 100000) / 100 : value,
        yearTh: toNumber(row?.year_th),
        month: toNumber(row?.month),
        week: toNumber(row?.week),
      };
    })
    .filter((row) => row.value > 0 && row.yearTh && row.month && row.week)
    .sort((a, b) => b.yearTh - a.yearTh || b.month - a.month || b.week - a.week)[0];
  if (!latest) throw providerError("PAYLOAD");
  return latest;
}

function createExploreProviders({ fetchImpl = fetch, now = Date.now, timeoutMs = 8000 } = {}) {
  const moistureCache = createSourceCache({ ttlMs: 12 * HOUR_MS, now });
  const damCache = createSourceCache({ ttlMs: 6 * HOUR_MS, now });
  // People edit the sheet all day, so it is read again every five minutes.
  const waterCache = createSourceCache({ ttlMs: 5 * 60 * 1000, now });
  const priceCache = createSourceCache({ ttlMs: 24 * HOUR_MS, now });

  async function fetchJson(url, read = (response) => response.json()) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url, {
        method: "GET", headers: { Accept: "application/json" },
        redirect: "error", signal: controller.signal,
      });
      if (!response?.ok) throw providerError("HTTP");
      return await read(response);
    } catch (error) {
      if (controller.signal.aborted) throw providerError("TIMEOUT");
      throw error?.code === "HTTP" ? error : providerError("NETWORK");
    } finally {
      clearTimeout(timeoutId);
    }
  }

  function getSoilMoisture({ latitude, longitude }) {
    const lat = Number(latitude.toFixed(1));
    const lng = Number(longitude.toFixed(1));
    return moistureCache.get(`${lat},${lng}`, async () => {
      const today = bangkokDay(now());
      const compact = (day) => day.replaceAll("-", "");
      return parseSoilMoisture(await fetchJson(
        "https://power.larc.nasa.gov/api/temporal/daily/point?parameters=GWETTOP&community=AG" +
        `&longitude=${lng}&latitude=${lat}&start=${compact(monthsBefore(today, 13))}&end=${compact(today)}&format=JSON`,
      ));
    });
  }

  async function getReservoir(point) {
    const dams = await damCache.get("dams", async () => parseDams(await fetchJson(DAM_URL)));
    const today = bangkokDay(now());
    const nearest = dams
      .filter((dam) => {
        const age = daysBetween(dam.asOf, today);
        return age >= 0 && age <= DAM_MAX_AGE_DAYS;
      })
      .map((dam) => ({ dam, distance: distanceKm(point, dam) }))
      .sort((a, b) => a.distance - b.distance)[0];
    if (!nearest) return { status: "NO_DATA", source: SOURCES.reservoir };
    const { name, percentFull, lat, lng, asOf } = nearest.dam;
    return {
      status: "AVAILABLE", name: name.trim(), percentFull,
      distanceKm: Math.round(nearest.distance * 10) / 10, lat, lng, asOf, source: SOURCES.reservoir,
    };
  }

  async function getWaterSource(point) {
    const params = new URLSearchParams({ tqx: "out:json", headers: "1", sheet: "WaterResources", tq: WATER_QUERY });
    const places = await waterCache.get("places", async () => parseWaterSources(
      await fetchJson(`${WATER_SHEET_URL}?${params}`, (response) => response.text()),
    ));
    const nearest = places
      .map((place) => ({ place, distance: distanceKm(point, place) }))
      .filter(({ distance }) => distance <= WATER_MAX_KM)
      .sort((a, b) => a.distance - b.distance)[0];
    if (!nearest) return { status: "NO_DATA", source: SOURCES.waterSource };
    return {
      status: "AVAILABLE", ...nearest.place,
      distanceM: Math.round(nearest.distance * 1000), source: SOURCES.waterSource,
    };
  }

  async function getPrices() {
    // One cache key per product, so a failed product is retried without waiting a day.
    const results = await Promise.allSettled(Object.values(PRICE_PRODUCTS).map((name) => priceCache.get(name,
      async () => parsePrice(await fetchJson(
        `https://agriapi.nabc.go.th/api/weekly-prices/product?product_name=${encodeURIComponent(name)}&page=1`,
      )))));
    if (results.every((result) => result.status === "rejected")) throw results[0].reason;
    const [riceJasmine, riceWhite, maizeFeed] = results.map((result) => result.value ?? null);
    return { status: "AVAILABLE", riceJasmine, riceWhite, maizeFeed, source: SOURCES.prices };
  }

  return { getSoilMoisture, getReservoir, getWaterSource, getPrices };
}

module.exports = { SOURCES, createExploreProviders };
