const db = require("../config/database");
const parcelService = require("./parcelService");
const imageService = require("./parcelImageService");
const photoEditService = require("./parcelPhotoEditService");
const parcelMirrorService = require("./parcelMirrorService");
const activityLog = require("./activityLogService");
const appUserService = require("./appUserService");
const createHttpError = require("../utils/httpError");
const { isParcelSheetRowMissing, logGoogleFailure } = require("../utils/googleError");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 100;
const OWNER_CONTACT_FIELDS = Object.freeze({
  moo: { column: "address_moo", label: "หมู่ที่" },
  village: { column: "address_village", label: "หมู่บ้าน" },
  subdistrict: { column: "address_subdistrict", label: "ตำบล" },
  district: { column: "address_district", label: "อำเภอ" },
  phone: { column: "phone", label: "เบอร์โทร" },
});

function idValue(value) {
  return parcelService._private.validateUuid(value);
}

function parseCursor(value) {
  if (!value) return null;
  try {
    const decoded = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (!decoded || typeof decoded.updatedAt !== "string" || !Number.isFinite(Date.parse(decoded.updatedAt)) ||
      typeof decoded.id !== "string" || !UUID.test(decoded.id)) throw new Error("invalid");
    return { updatedAt: new Date(decoded.updatedAt).toISOString(), id: decoded.id };
  } catch {
    throw createHttpError(400, "ตำแหน่งหน้ารายการไม่ถูกต้อง");
  }
}

function encodeCursor(row) {
  return Buffer.from(JSON.stringify({ updatedAt: new Date(row.updated_at).toISOString(), id: row.id }), "utf8")
    .toString("base64url");
}

function boundedLimit(value) {
  const number = Number(value ?? DEFAULT_LIMIT);
  return Number.isInteger(number) && number > 0 ? Math.min(number, MAX_LIMIT) : DEFAULT_LIMIT;
}

function mapAdminParcel(row) {
  const parcel = parcelService._private.mapParcelRow(row);
  const mapped = {
    ...parcel,
    owner: {
      displayName: row.owner_display_name || "",
      firstName: row.owner_first_name || "",
      lastName: row.owner_last_name || "",
    },
    ownerName: [row.owner_first_name, row.owner_last_name].filter(Boolean).join(" "),
    photoCount: row.photo_count ?? null,
  };
  if (Object.hasOwn(row, "owner_address_moo") || Object.hasOwn(row, "owner_address_village") ||
    Object.hasOwn(row, "owner_address_subdistrict") || Object.hasOwn(row, "owner_address_district") ||
    Object.hasOwn(row, "owner_phone")) {
    mapped.owner.contact = mapOwnerContact(row, "owner_");
  }
  return mapped;
}

function mapOwnerContact(row, prefix = "") {
  const moo = row[`${prefix}address_moo`];
  return {
    moo: moo == null ? null : Number(moo),
    village: row[`${prefix}address_village`] ?? null,
    subdistrict: row[`${prefix}address_subdistrict`] ?? null,
    district: row[`${prefix}address_district`] ?? null,
    phone: row[`${prefix}phone`] ?? null,
  };
}

const TAMBON_JOIN = `LEFT JOIN LATERAL (
  SELECT t.sdist_code AS code, t.tambon AS name
  FROM gis.tambon AS t
  WHERE t.sdist_code IS NOT NULL AND ST_Covers(t.geom, ST_PointOnSurface(p.geom))
  ORDER BY t.sdist_code, t.id LIMIT 1
) AS tambon ON TRUE`;

function parcelFilters(options, params = [], conditions = []) {
  const q = typeof options.q === "string" ? options.q.trim().slice(0, 120) : "";
  const crop = typeof options.crop === "string" ? options.crop.trim().slice(0, 100) : "";
  if (q) {
    params.push(`%${q}%`);
    conditions.push(`(
      p.parcel_code ILIKE $${params.length} OR p.parcel_name ILIKE $${params.length} OR
      u.first_name ILIKE $${params.length} OR u.last_name ILIKE $${params.length} OR
      u.display_name ILIKE $${params.length} OR concat_ws(' ', u.first_name, u.last_name) ILIKE $${params.length} OR
      concat_ws(' ', p.landowner_first_name, p.landowner_last_name) ILIKE $${params.length}
    )`);
  }
  if (crop) {
    params.push(crop);
    conditions.push(`p.crop_type = $${params.length}`);
  }
  const tambon = typeof options.tambon === "string" ? options.tambon.trim().slice(0, 100) : "";
  if (tambon) {
    params.push(tambon);
    conditions.push(`COALESCE(tambon.code, 'none') = $${params.length}`);
  }
  return { params, conditions, tambon };
}

function whereClause(conditions) {
  return conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
}

async function listParcels(database = db, options = {}, google = null) {
  const cursor = parseCursor(options.cursor);
  const limit = boundedLimit(options.limit);
  const { params, conditions, tambon } = parcelFilters(options);
  if (cursor) {
    params.push(cursor.updatedAt, cursor.id);
    conditions.push(`(p.updated_at, p.id) < ($${params.length - 1}::timestamptz, $${params.length}::uuid)`);
  }
  params.push(limit + 1);
  const result = await database.query(`
    SELECT p.id, p.parcel_code, p.parcel_name, p.crop_type, p.rice_variety,
      to_char(p.planting_date, 'YYYY-MM-DD') AS planting_date, p.note,
      p.water_sources, p.water_source_other, p.recorder_role,
      p.landowner_first_name, p.landowner_last_name,
      ROUND(ST_Area(p.geom)::numeric, 2) AS area_sqm,
      ROUND((ST_Area(p.geom) / 1600.0)::numeric, 2) AS area_rai,
      ST_AsGeoJSON(ST_Transform(p.geom, 4326))::json AS geometry,
      ST_Y(ST_Transform(ST_PointOnSurface(p.geom), 4326)) AS representative_lat,
      ST_X(ST_Transform(ST_PointOnSurface(p.geom), 4326)) AS representative_lng,
      p.created_at, p.updated_at, p.owner_user_id,
      u.display_name AS owner_display_name, u.first_name AS owner_first_name,
      u.last_name AS owner_last_name
    FROM app.parcels AS p
    JOIN app.users AS u ON u.id = p.owner_user_id
    ${tambon ? TAMBON_JOIN : ""}
    ${whereClause(conditions)}
    ORDER BY p.updated_at DESC, p.id DESC
    LIMIT $${params.length};
  `, params);
  const hasMore = result.rows.length > limit;
  const rows = result.rows.slice(0, limit);
  let photoCounts = null;
  if (google?.enabled && rows.length) {
    try {
      photoCounts = await google.getParcelImageCounts(rows.map((row) => ({
        parcelCode: row.parcel_code, ownerUserId: row.owner_user_id,
      })));
    } catch (error) {
      logGoogleFailure("admin-parcel-list-image-counts", error);
    }
  }
  const parcels = rows.map((row) => mapAdminParcel({ ...row,
    photo_count: photoCounts?.get(row.parcel_code) ?? null }));
  return { parcels, nextCursor: hasMore ? encodeCursor(rows[rows.length - 1]) : null };
}

async function getParcelRecord(parcelId, database = db) {
  const id = idValue(parcelId);
  const result = await database.query(`
    SELECT p.id, p.parcel_code, p.parcel_name, p.crop_type, p.rice_variety,
      to_char(p.planting_date, 'YYYY-MM-DD') AS planting_date, p.note,
      p.water_sources, p.water_source_other, p.recorder_role,
      p.landowner_first_name, p.landowner_last_name,
      ROUND(ST_Area(p.geom)::numeric, 2) AS area_sqm,
      ROUND((ST_Area(p.geom) / 1600.0)::numeric, 2) AS area_rai,
      ST_AsGeoJSON(ST_Transform(p.geom, 4326))::json AS geometry,
      ST_Y(ST_Transform(ST_PointOnSurface(p.geom), 4326)) AS representative_lat,
      ST_X(ST_Transform(ST_PointOnSurface(p.geom), 4326)) AS representative_lng,
      p.created_at, p.updated_at, p.owner_user_id,
      u.display_name AS owner_display_name, u.first_name AS owner_first_name,
      u.last_name AS owner_last_name, u.address_moo AS owner_address_moo,
      u.address_village AS owner_address_village, u.address_subdistrict AS owner_address_subdistrict,
      u.address_district AS owner_address_district, u.phone AS owner_phone
    FROM app.parcels AS p
    JOIN app.users AS u ON u.id = p.owner_user_id
    WHERE p.id = $1;
  `, [id]);
  if (!result.rows[0]) throw createHttpError(404, "ไม่พบแปลง");
  return result.rows[0];
}

async function getParcel(parcelId, database = db, google = null) {
  const row = await getParcelRecord(parcelId, database);
  const photoCount = google?.enabled
    ? await google.getParcelImageCount(row.parcel_code, row.owner_user_id)
    : 0;
  return { ...mapAdminParcel({ ...row, photo_count: photoCount }),
    images: Array.from({ length: photoCount }, (_, index) => ({ index })) };
}

function normalizeOwnerContact(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw createHttpError(400, "ข้อมูลผู้ติดต่อไม่ถูกต้อง");
  }
  const keys = Object.keys(payload);
  if (keys.some((key) => !Object.hasOwn(OWNER_CONTACT_FIELDS, key))) {
    throw createHttpError(400, "ข้อมูลผู้ติดต่อไม่ถูกต้อง");
  }
  const values = {};
  for (const key of keys) {
    const value = payload[key];
    if (key === "moo") {
      if (value == null || value === "") {
        values.moo = null;
        continue;
      }
      let moo = value;
      if (typeof value === "string" && /^\d+$/.test(value.trim())) moo = Number(value.trim());
      if (!Number.isInteger(moo) || moo < 1 || moo > 99) {
        throw createHttpError(400, "หมู่ที่ไม่ถูกต้อง");
      }
      values.moo = moo;
      continue;
    }
    if (key === "phone") {
      if (value == null) { values.phone = null; continue; }
      if (typeof value !== "string") throw createHttpError(400, "เบอร์โทรไม่ถูกต้อง");
      const phone = value.replace(/[\s-]+/g, "");
      if (!phone) { values.phone = null; continue; }
      if (!/^0[0-9]{8,9}$/.test(phone)) throw createHttpError(400, "เบอร์โทรไม่ถูกต้อง");
      values.phone = phone;
      continue;
    }
    if (value == null) { values[key] = null; continue; }
    if (typeof value !== "string") throw createHttpError(400, "ข้อมูลที่อยู่ไม่ถูกต้อง");
    const text = value.trim();
    if (!text) { values[key] = null; continue; }
    if ([...text].length > 120) throw createHttpError(400, "ข้อมูลที่อยู่ต้องไม่เกิน 120 ตัวอักษร");
    values[key] = text;
  }
  return values;
}

function contactValuesEqual(left, right) {
  return Object.is(left == null ? null : left, right == null ? null : right);
}

async function updateOwnerContact(database, adminUserId, parcelId, payload) {
  const source = database || db;
  const id = idValue(parcelId);
  const actorUserId = idValue(adminUserId);
  const values = normalizeOwnerContact(payload);
  const keys = Object.keys(values);
  let output;
  let client = source;
  let shouldRelease = false;
  if (typeof source.connect === "function") {
    client = await source.connect();
    shouldRelease = true;
  } else if (typeof source.pool?.connect === "function") {
    client = await source.pool.connect();
    shouldRelease = true;
  }

  try {
    await client.query("BEGIN");
    try {
      const parcelResult = await client.query(`
        SELECT owner_user_id, parcel_code
        FROM app.parcels
        WHERE id = $1
        LIMIT 1;
      `, [id]);
      const parcel = parcelResult.rows[0];
      if (!parcel) throw createHttpError(404, "ไม่พบแปลง");

      const ownerResult = await client.query(`
        SELECT id, address_moo, address_village, address_subdistrict, address_district, phone
        FROM app.users
        WHERE id = $1
        FOR UPDATE;
      `, [parcel.owner_user_id]);
      const owner = ownerResult.rows[0];
      if (!owner) throw createHttpError(404, "ไม่พบเจ้าของแปลง");

      const before = mapOwnerContact(owner);
      const changes = {};
      for (const key of keys) {
        const column = OWNER_CONTACT_FIELDS[key].column;
        const from = before[key];
        const to = values[key];
        if (!contactValuesEqual(from, to)) changes[column] = { from, to };
      }

      if (Object.keys(changes).length) {
        const changedKeys = keys.filter((key) => Object.hasOwn(changes, OWNER_CONTACT_FIELDS[key].column));
        const params = [parcel.owner_user_id];
        const assignments = changedKeys.map((key) => {
          params.push(values[key]);
          return `${OWNER_CONTACT_FIELDS[key].column} = $${params.length}`;
        });
        const updated = await client.query(`
          UPDATE app.users
          SET ${assignments.join(", ")}, updated_at = now()
          WHERE id = $1
          RETURNING address_moo, address_village, address_subdistrict, address_district, phone;
        `, params);
        if (!updated.rows[0]) throw createHttpError(404, "ไม่พบเจ้าของแปลง");
        output = mapOwnerContact(updated.rows[0]);
        await activityLog.recordActivity(client, {
          actorUserId,
          actorKind: "admin",
          action: "user.update",
          parcel: { id, parcelCode: parcel.parcel_code, ownerUserId: parcel.owner_user_id },
          targetUserId: parcel.owner_user_id,
          changes,
        });
      } else {
        output = before;
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    if (shouldRelease) client.release();
  }
  return { contact: output };
}

function parseBounds(bbox) {
  if (typeof bbox !== "string" || !/^[-0-9.,]+$/.test(bbox) || bbox.split(",").some((part) => !part)) {
    throw createHttpError(400, "ขอบเขตแผนที่ไม่ถูกต้อง");
  }
  const values = bbox.split(",").map(Number);
  const [west, south, east, north] = values;
  if (values.length !== 4 || !values.every(Number.isFinite) || west < -180 || east > 180 ||
    south < -85 || north > 85 || west >= east || south >= north || east - west > 1 || north - south > 1) {
    throw createHttpError(400, "กรุณาซูมเข้าเพื่อดูขอบเขตแปลง");
  }
  return values;
}

async function getOverview(database = db, options = {}) {
  const rawDays = options.days ?? 7;
  if (![7, 14, 30, "7", "14", "30"].includes(rawDays)) {
    throw createHttpError(400, "ช่วงวันไม่ถูกต้อง");
  }
  const { params, conditions, tambon } = parcelFilters(options);
  const optionsConditions = tambon ? conditions.slice(0, -1) : conditions;
  params.push(Number(rawDays));
  const daysParam = `$${params.length}::integer`;
  const selectedTambon = tambon ? `WHERE code = $${params.length - 1}` : "";
  const result = await database.query(`
    WITH clock AS (SELECT (now() AT TIME ZONE 'Asia/Bangkok')::date AS today),
    classified AS (
      SELECT p.crop_type AS crop, (p.created_at AT TIME ZONE 'Asia/Bangkok')::date AS day,
        COALESCE(tambon.code, 'none') AS code, COALESCE(tambon.name, 'ไม่ระบุตำบล') AS name
      FROM app.parcels AS p
      JOIN app.users AS u ON u.id = p.owner_user_id
      ${TAMBON_JOIN}
      ${whereClause(optionsConditions)}
    ), filtered AS (SELECT crop, day FROM classified ${selectedTambon}),
    crop_counts AS (SELECT crop, count(*) AS count FROM filtered GROUP BY crop),
    tambon_counts AS (SELECT code, min(name) AS name, count(*) AS count FROM classified GROUP BY code),
    day_counts AS (SELECT day, count(*) AS count FROM filtered GROUP BY day),
    calendar AS (
      SELECT clock.today - offset_days AS day
      FROM clock CROSS JOIN generate_series(0, ${daysParam} - 1) AS series(offset_days)
    )
    SELECT json_build_object(
      'total', (SELECT count(*) FROM filtered),
      'today', COALESCE((SELECT count FROM day_counts WHERE day = clock.today), 0),
      'yesterday', COALESCE((SELECT count FROM day_counts WHERE day = clock.today - 1), 0),
      'crops', COALESCE((SELECT json_agg(crop_counts ORDER BY crop) FROM crop_counts), '[]'::json),
      'daily', (SELECT json_agg(json_build_object('date', to_char(calendar.day, 'YYYY-MM-DD'),
        'count', COALESCE(day_counts.count, 0)) ORDER BY calendar.day)
        FROM calendar LEFT JOIN day_counts USING (day)),
      'tambons', COALESCE((SELECT json_agg(tambon_counts ORDER BY name, code) FROM tambon_counts), '[]'::json)
    ) AS summary FROM clock;
  `, params);
  return result.rows[0].summary;
}

async function listPoints(database = db, options = {}) {
  const { params, conditions } = parcelFilters(options);
  const result = await database.query(`
    SELECT p.id, p.parcel_code, p.parcel_name, p.crop_type,
      ST_Y(ST_Transform(ST_PointOnSurface(p.geom), 4326)) AS lat,
      ST_X(ST_Transform(ST_PointOnSurface(p.geom), 4326)) AS lng,
      COALESCE(tambon.code, 'none') AS tambon_code
    FROM app.parcels AS p
    JOIN app.users AS u ON u.id = p.owner_user_id
    ${TAMBON_JOIN}
    ${whereClause(conditions)}
    ORDER BY p.id;
  `, params);
  return { parcels: result.rows.map((row) => ({
    id: row.id, parcelCode: row.parcel_code, parcelName: row.parcel_name,
    cropType: row.crop_type, lat: row.lat, lng: row.lng, tambonCode: row.tambon_code,
  })) };
}

async function listOutlines(database = db, bbox, options = {}) {
  const bounds = parseBounds(bbox);
  const { params, conditions, tambon } = parcelFilters(options, bounds, [
    "ST_Intersects(p.geom, ST_Transform(ST_MakeEnvelope($1, $2, $3, $4, 4326), 32647))",
  ]);
  const result = await database.query(`
    SELECT p.id, p.parcel_code, p.parcel_name, p.crop_type,
      ST_AsGeoJSON(ST_Transform(p.geom, 4326))::json AS geometry
    FROM app.parcels AS p
    JOIN app.users AS u ON u.id = p.owner_user_id
    ${tambon ? TAMBON_JOIN : ""}
    ${whereClause(conditions)}
    ORDER BY p.id
    LIMIT 501;
  `, params);
  return {
    type: "FeatureCollection",
    features: result.rows.slice(0, 500).map((row) => ({
      type: "Feature",
      properties: { parcelId: row.id, parcelCode: row.parcel_code, parcelName: row.parcel_name, cropType: row.crop_type },
      geometry: row.geometry,
    })),
    truncated: result.rows.length > 500,
  };
}

function normalizeAdminPayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw createHttpError(400, "ข้อมูลแปลงไม่ถูกต้อง");
  }
  const allowed = new Set(["parcelName", "cropType", "riceVariety", "plantingDate", "note",
    "waterSources", "waterSourceOther", "landownerFirstName", "landownerLastName"]);
  if (Object.keys(payload).some((key) => !allowed.has(key))) throw createHttpError(400, "ข้อมูลแปลงไม่ถูกต้อง");
  const out = {};
  const has = (key) => Object.prototype.hasOwnProperty.call(payload, key);
  const text = (key, max, label, required = false) => {
    if (!has(key)) return;
    if (payload[key] == null && !required) { out[key] = null; return; }
    if (typeof payload[key] !== "string" || payload[key].length > max) throw createHttpError(400, label);
    out[key] = parcelService._private.normalizeText(payload[key]);
    if (required && !out[key]) throw createHttpError(400, label);
  };
  text("parcelName", 150, "ชื่อแปลงต้องไม่เกิน 150 ตัวอักษร");
  text("cropType", 100, "กรุณาระบุชนิดพืช", true);
  text("riceVariety", 150, "พันธุ์ต้องไม่เกิน 150 ตัวอักษร");
  if (has("plantingDate")) out.plantingDate = parcelService._private.validateDate(payload.plantingDate);
  if (has("note")) out.note = parcelService._private.validateNote(payload.note);
  if (has("waterSources")) {
    Object.assign(out, parcelService._private.validateWaterSources(payload.waterSources, payload.waterSourceOther));
  } else if (has("waterSourceOther")) {
    throw createHttpError(400, "กรุณาส่งรายการแหล่งน้ำพร้อมรายละเอียด");
  }
  for (const key of ["landownerFirstName", "landownerLastName"]) {
    if (!has(key)) continue;
    if (payload[key] === null) { out[key] = null; continue; }
    if (typeof payload[key] !== "string") throw createHttpError(400, "กรุณาระบุชื่อเจ้าของแปลง");
    out[key] = appUserService.validateRealName(payload[key]);
  }
  if (!Object.keys(out).length) throw createHttpError(400, "ไม่มีข้อมูลสำหรับแก้ไข");
  return out;
}

function adminUpdateSql() {
  return `
    UPDATE app.parcels AS p
    SET parcel_name = CASE WHEN $2 THEN $3 ELSE p.parcel_name END,
      crop_type = CASE WHEN $4 THEN $5 ELSE p.crop_type END,
      rice_variety = CASE WHEN $6 THEN $7 ELSE p.rice_variety END,
      planting_date = CASE WHEN $8 THEN $9::date ELSE p.planting_date END,
      note = CASE WHEN $10 THEN $11 ELSE p.note END,
      water_sources = CASE WHEN $12 THEN $13::text[] ELSE p.water_sources END,
      water_source_other = CASE WHEN $12 THEN $14 ELSE p.water_source_other END,
      landowner_first_name = CASE WHEN $15 THEN $16 ELSE p.landowner_first_name END,
      landowner_last_name = CASE WHEN $17 THEN $18 ELSE p.landowner_last_name END,
      updated_at = now()
    WHERE p.id = $1 AND p.owner_user_id = $19
    RETURNING p.id, p.parcel_code, p.parcel_name, p.crop_type, p.rice_variety,
      to_char(p.planting_date, 'YYYY-MM-DD') AS planting_date, p.note,
      p.water_sources, p.water_source_other, p.recorder_role,
      p.landowner_first_name, p.landowner_last_name,
      ROUND(ST_Area(p.geom)::numeric, 2) AS area_sqm,
      ROUND((ST_Area(p.geom) / 1600.0)::numeric, 2) AS area_rai,
      ST_AsGeoJSON(ST_Transform(p.geom, 4326))::json AS geometry,
      ST_Y(ST_Transform(ST_PointOnSurface(p.geom), 4326)) AS representative_lat,
      ST_X(ST_Transform(ST_PointOnSurface(p.geom), 4326)) AS representative_lng,
      p.created_at, p.updated_at;
  `;
}

async function updateAdminRecord(client, parcelId, ownerUserId, values) {
  const has = (key) => Object.prototype.hasOwnProperty.call(values, key);
  const updated = await client.query(adminUpdateSql(), [
    parcelId, has("parcelName"), values.parcelName ?? null,
    has("cropType"), values.cropType ?? null,
    has("riceVariety"), values.riceVariety ?? null,
    has("plantingDate"), values.plantingDate ?? null,
    has("note"), values.note ?? null,
    has("waterSources"), values.waterSources ?? [], values.waterSourceOther ?? null,
    has("landownerFirstName"), values.landownerFirstName ?? null,
    has("landownerLastName"), values.landownerLastName ?? null,
    ownerUserId,
  ]);
  const row = updated.rows[0];
  if (!row) throw createHttpError(404, "ไม่พบแปลง");
  return parcelService._private.mapParcelRow(row);
}

async function updateParcelAsAdmin(parcelId, payload, adminUserId, google, dependencies = {}) {
  const id = idValue(parcelId);
  const actorUserId = idValue(adminUserId);
  const values = normalizeAdminPayload(payload);
  const database = dependencies.database || db;
  const withLock = dependencies.withMutationLock || parcelService.withParcelMutationLock;
  const assertNoSavedEdit = dependencies.assertNoSavedEdit || photoEditService.assertNoSavedEdit;
  const mirrorUser = dependencies.mirrorUser || parcelMirrorService.mirrorUser;
  const mirrorParcel = dependencies.mirrorParcel || parcelMirrorService.mirrorParcel;
  let resultValue;
  let mirrorPending = false;
  let ownerUserId;
  await withLock(id, async (client) => {
    await assertNoSavedEdit(id, client);
    await client.query("BEGIN");
    try {
      const before = await activityLog.readParcelSnapshot(client, id);
      if (!before) throw createHttpError(404, "ไม่พบแปลง");
      ownerUserId = before.owner_user_id;
      if (Object.prototype.hasOwnProperty.call(values, "landownerFirstName") ||
        Object.prototype.hasOwnProperty.call(values, "landownerLastName")) {
        const landowner = await appUserService.resolveLandowner(before.owner_user_id, {
          recorderRole: before.recorder_role,
          landownerFirstName: values.landownerFirstName,
          landownerLastName: values.landownerLastName,
        }, client);
        values.landownerFirstName = landowner.landownerFirstName;
        values.landownerLastName = landowner.landownerLastName;
      }
      if (Object.prototype.hasOwnProperty.call(values, "parcelName")) {
        const owner = await client.query("SELECT id FROM app.users WHERE id = $1 FOR UPDATE", [before.owner_user_id]);
        if (!owner.rows[0]) throw createHttpError(404, "ไม่พบแปลง");
        await parcelService._private.assertAutomaticStyleNameAvailable(client, before.owner_user_id,
          values.parcelName, id);
      }
      const parcel = await updateAdminRecord(client, id, before.owner_user_id, values);
      const after = await activityLog.readParcelSnapshot(client, id);
      const changes = activityLog.diffParcelFields(before, after);
      if (changes) await activityLog.recordActivity(client, {
        actorUserId, actorKind: "admin", action: "parcel.update",
        parcel: { id: parcel.id, parcelCode: parcel.parcelCode,
          parcelName: parcel.parcelName, ownerUserId: before.owner_user_id }, changes,
      });
      await client.query("COMMIT");
      resultValue = parcel;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
    if (google?.enabled) {
      let mirrored = false;
      await parcelMirrorService.bestEffortMirror("parcel", "admin-update", { parcelId: id }, async () => {
        await mirrorUser(ownerUserId, google, client);
        await mirrorParcel(id, google, client);
        mirrored = true;
      });
      mirrorPending = !mirrored;
    }
  });
  return { parcel: resultValue, mirrorPending };
}

async function deleteParcelAsAdmin(parcelId, adminUserId, google, dependencies = {}) {
  const id = idValue(parcelId);
  const actorUserId = idValue(adminUserId);
  if (!google?.enabled) throw createHttpError(503, "ยังไม่ได้ตั้งค่าบริการรูปภาพแปลง");
  const database = dependencies.database || db;
  const withLock = dependencies.withMutationLock || parcelService.withParcelMutationLock;
  const assertNoSavedEdit = dependencies.assertNoSavedEdit || photoEditService.assertNoSavedEdit;
  let queued;
  await withLock(id, async (client) => {
    const current = await activityLog.readParcelSnapshot(client, id);
    if (!current) throw createHttpError(404, "ไม่พบแปลง");
    await assertNoSavedEdit(id, client);
    let fileIds = [];
    try {
      const images = await google.getParcelImages(current.parcel_code, current.owner_user_id);
      fileIds = images.map((image) => image.fileId);
    } catch (error) {
      if (!isParcelSheetRowMissing(error) && (error?.isSheetReadFailure !== true ||
        !["sheets-read", "sheets-header-check"].includes(error?.googleStage))) throw error;
      logGoogleFailure("parcel-cleanup-metadata-unavailable", error, { parcelId: id });
    }
    await client.query("BEGIN");
    try {
      const snapshot = await activityLog.readParcelSnapshot(client, id);
      if (!snapshot || snapshot.owner_user_id !== current.owner_user_id || snapshot.parcel_code !== current.parcel_code) {
        throw createHttpError(404, "ไม่พบแปลง");
      }
      const deleted = await client.query(`
        DELETE FROM app.parcels
        WHERE id = $1 AND owner_user_id = $2 AND parcel_code = $3
        RETURNING id;
      `, [id, current.owner_user_id, current.parcel_code]);
      if (!deleted.rows[0]) throw createHttpError(404, "ไม่พบแปลง");
      const job = await client.query(`
        INSERT INTO app.cleanup_jobs (parcel_id, parcel_code, remaining_file_ids, hold_until, archive_purged)
        VALUES ($1, $2, $3::text[], now() + ($4::int * interval '1 day'), false)
        RETURNING id;
      `, [id, current.parcel_code, fileIds, parcelService.CLEANUP_HOLD_DAYS]);
      await activityLog.recordActivity(client, {
        actorUserId, actorKind: "admin", action: "parcel.delete",
        parcel: { id: snapshot.id, parcelCode: snapshot.parcel_code,
          parcelName: snapshot.parcel_name, ownerUserId: snapshot.owner_user_id }, snapshot,
      });
      await client.query("COMMIT");
      queued = { jobId: job.rows[0].id, fileCount: fileIds.length };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });
  return queued;
}

async function getParcelImageForAdmin(parcelId, imageIndex, google, database = db) {
  const row = await getParcelRecord(parcelId, database);
  const index = Number(imageIndex);
  const fileId = await imageService.getExplicitOwnerImageFileId(row.id, row.owner_user_id, index, google, database);
  return google.getImage(fileId);
}

module.exports = {
  listParcels,
  getOverview,
  listPoints,
  getParcel,
  listOutlines,
  updateParcelAsAdmin,
  updateOwnerContact,
  deleteParcelAsAdmin,
  getParcelImageForAdmin,
  _private: { parseCursor, encodeCursor, normalizeAdminPayload, normalizeOwnerContact, adminUpdateSql, updateAdminRecord, getParcelRecord },
};
