// Explore panel: gathers independent data groups for one point. One failing group never hides the others.
const db = require("../config/database");
const { isInsidePhayao } = require("./weatherService");
const { SOURCES, createExploreProviders } = require("./exploreProviders");

const GROUP_SOURCES = Object.freeze({
  soilMoisture: SOURCES.soilMoisture,
  reservoir: SOURCES.reservoir,
  // The agency behind gis.stream is not recorded in the project, so it is not named here.
  waterPoint: "ชั้นข้อมูลแม่น้ำและลำห้วยในระบบ",
  waterSource: SOURCES.waterSource,
  prices: SOURCES.prices,
});

// Same nearest-stream ordering as POINT_QUERY in riceSuitabilityService.js.
const WATER_POINT_QUERY = `
WITH p AS (
  SELECT ST_Transform(
    ST_SetSRID(ST_MakePoint($1::double precision, $2::double precision), 4326),
    32647
  ) AS geom
),
n AS (
  SELECT s.id, ST_ClosestPoint(s.geom, p.geom) AS pt
  FROM gis.stream s
  CROSS JOIN p
  ORDER BY s.geom <-> p.geom
  LIMIT 1
)
SELECT id, ST_Y(ST_Transform(pt, 4326)) AS lat, ST_X(ST_Transform(pt, 4326)) AS lng
FROM n;
`;

const defaultProviders = createExploreProviders();

function parseDisabledSources(value) {
  return new Set(String(value || "").split(",").map((name) => name.trim()).filter(Boolean));
}

// Points outside this box cannot be in Phayao and may not transform to EPSG:32647.
function isInUtm47Area({ latitude, longitude }) {
  return latitude >= 0 && latitude <= 84 && longitude >= 96 && longitude <= 102;
}

async function getWaterPoint({ latitude, longitude }, database) {
  const result = await database.query(WATER_POINT_QUERY, [longitude, latitude]);
  const row = result.rows[0];
  if (!row) return { status: "NO_DATA", source: GROUP_SOURCES.waterPoint };
  return {
    status: "AVAILABLE",
    id: Number(row.id),
    lat: Number(row.lat),
    lng: Number(row.lng),
    source: GROUP_SOURCES.waterPoint,
  };
}

function logFailure(logger, group, error) {
  // Error messages can contain a URL with coordinates; only a short code is logged.
  const code = /^[A-Z0-9_]{1,40}$/.test(error?.code || "") ? error.code : "ERROR";
  logger?.warn?.(JSON.stringify({ event: "explore-source-unavailable", group, code }));
}

async function getExploreNearby(point, dependencies = {}) {
  const {
    providers = defaultProviders,
    isInsidePhayao: checkInside = isInsidePhayao,
    database = db,
    env = process.env,
    logger = console,
  } = dependencies;
  const disabled = parseDisabledSources(env.EXPLORE_DISABLED_SOURCES);

  let inside = false;
  let insideError = null;
  if (isInUtm47Area(point)) {
    try {
      inside = await checkInside(point.latitude, point.longitude);
    } catch (error) {
      insideError = error;
    }
  }

  const loaders = {
    soilMoisture: () => providers.getSoilMoisture(point),
    reservoir: () => providers.getReservoir(point),
    waterPoint: () => {
      if (insideError) throw insideError;
      return getWaterPoint(point, database);
    },
    waterSource: () => providers.getWaterSource(point),
    prices: () => providers.getPrices(),
  };
  const groups = Object.keys(loaders);
  const results = await Promise.allSettled(groups.map(async (group) => {
    if (disabled.has(group)) return { status: "DISABLED" };
    if (!inside && !insideError) return { status: "NO_DATA", source: GROUP_SOURCES[group] };
    return loaders[group]();
  }));

  const response = { success: true };
  groups.forEach((group, index) => {
    const result = results[index];
    if (result.status === "fulfilled") {
      response[group] = result.value;
      return;
    }
    logFailure(logger, group, result.reason);
    response[group] = { status: "UNAVAILABLE", source: GROUP_SOURCES[group] };
  });
  return response;
}

module.exports = { WATER_POINT_QUERY, getExploreNearby };
