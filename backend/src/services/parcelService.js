// Service จัดการแปลงเกษตร: validate, แปลง geometry, บันทึก, อ่าน, ลบ
const db = require("../config/database");
const appUserService = require("./appUserService");
const createHttpError = require("../utils/httpError");
const createRequests = require("./parcelCreateRequestService");
const { recordActivity, readParcelSnapshot } = require("./activityLogService");

const MIN_PARCEL_AREA_SQM = 10;
const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 500;
const CLEANUP_HOLD_DAYS = 30;
const PARCEL_NOT_FOUND_MESSAGE = "Parcel not found";
const AUTH_REQUIRED_MESSAGE = "LINE authentication required";
const MAX_AUTO_PARCEL_NAME_NUMBER = 9223372036854775807n;
const AUTOMATIC_PARCEL_NAME = /^แปลงที่ [1-9][0-9]*$/;

// Smallest positive number not used by an existing automatic-style name.
// Result never exceeds names.length + 1, so no MAX check is needed.
function smallestFreeAutoParcelNumber(names) {
  const used = new Set();
  for (const name of names) {
    if (AUTOMATIC_PARCEL_NAME.test(name || "")) used.add(BigInt(name.slice("แปลงที่ ".length)));
  }
  let number = 1n;
  while (used.has(number)) number += 1n;
  return number;
}

async function listOwnerAutoParcelNames(database, ownerUserId) {
  const result = await database.query(
    "SELECT parcel_name FROM app.parcels WHERE owner_user_id = $1 AND parcel_name ~ '^แปลงที่ [1-9][0-9]*$';",
    [ownerUserId]
  );
  return result.rows.map((row) => row.parcel_name);
}

function normalizeText(value) {
  if (value === null || value === undefined) {
    return null;
  }

  const text = String(value).trim().replace(/\s+/g, " ");
  return text || null;
}

function validateDate(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const text = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    throw createHttpError(400, "รูปแบบวันที่ปลูกไม่ถูกต้อง");
  }

  const date = new Date(`${text}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) {
    throw createHttpError(400, "รูปแบบวันที่ปลูกไม่ถูกต้อง");
  }

  return text;
}

function validateUuid(value) {
  const text = normalizeText(value);

  if (!text || !/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/.test(text)) {
    throw createHttpError(400, "รหัสแปลงไม่ถูกต้อง");
  }

  return text;
}

function validateNote(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string" || value.length > 5000) {
    throw createHttpError(400, "หมายเหตุต้องเป็นข้อความไม่เกิน 5000 ตัวอักษร");
  }
  return value.trim() || null;
}

function validateWaterSources(sources = [], other = null) {
  const allowed = new Set(["rain", "irrigation", "surface", "pond", "groundwater", "other"]);
  if (!Array.isArray(sources) || sources.length > 6 ||
      sources.some((source) => typeof source !== "string" || !allowed.has(source))) {
    throw createHttpError(400, "ข้อมูลแหล่งน้ำไม่ถูกต้อง");
  }
  const waterSources = [...new Set(sources)];
  if (other !== null && other !== undefined && (typeof other !== "string" || other.length > 200)) {
    throw createHttpError(400, "รายละเอียดแหล่งน้ำต้องไม่เกิน 200 ตัวอักษร");
  }
  const waterSourceOther = waterSources.includes("other") ? (other || "").trim() : null;
  if (waterSources.includes("other") && !waterSourceOther) {
    throw createHttpError(400, "กรุณาระบุแหล่งน้ำอื่น ๆ");
  }
  return { waterSources, waterSourceOther };
}

function validateAppUserId(value) {
  return validateUuid(value);
}

function validateGeometry(geometry) {
  // รับแค่ Polygon หรือ MultiPolygon เพื่อให้ geometry ที่บันทึกเป็นแปลงจริง
  if (!geometry || typeof geometry !== "object") {
    throw createHttpError(400, "กรุณาวาดขอบเขตแปลงก่อน");
  }

  if (geometry.type !== "Polygon" && geometry.type !== "MultiPolygon") {
    throw createHttpError(400, "รองรับเฉพาะขอบเขตแปลงแบบ Polygon หรือ MultiPolygon");
  }

  if (!Array.isArray(geometry.coordinates) || geometry.coordinates.length === 0) {
    throw createHttpError(400, "กรุณาวาดขอบเขตแปลงก่อน");
  }

  return geometry;
}

function mapParcelRow(row) {
  // แปลงชื่อคอลัมน์จาก database ให้เป็นชื่อที่ frontend ใช้สะดวก
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    parcelCode: row.parcel_code,
    recorderRole: row.recorder_role || null,
    landownerFirstName: row.landowner_first_name || "",
    landownerLastName: row.landowner_last_name || "",
    parcelName: row.parcel_name,
    cropType: row.crop_type,
    riceVariety: row.rice_variety,
    plantingDate: row.planting_date,
    note: row.note,
    waterSources: row.water_sources || [],
    waterSourceOther: row.water_source_other || null,
    areaSqm: row.area_sqm === null ? null : Number(row.area_sqm),
    areaRai: row.area_rai === null ? null : Number(row.area_rai),
    representativePoint: !Number.isFinite(Number(row.representative_lat)) ||
      !Number.isFinite(Number(row.representative_lng)) ||
      row.representative_lat == null || row.representative_lng == null
      ? null
      : { latitude: Number(row.representative_lat), longitude: Number(row.representative_lng) },
    geometry: row.geometry,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const PARCEL_SELECT_FIELDS = `
  id,
  parcel_code,
  parcel_name,
  crop_type,
  rice_variety,
  to_char(planting_date, 'YYYY-MM-DD') AS planting_date,
  note,
  water_sources,
  water_source_other,
  recorder_role, landowner_first_name, landowner_last_name,
  ROUND(ST_Area(geom)::numeric, 2) AS area_sqm,
  ROUND((ST_Area(geom) / 1600.0)::numeric, 2) AS area_rai,
  ST_AsGeoJSON(ST_Transform(geom, 4326))::json AS geometry,
  ST_Y(ST_Transform(ST_PointOnSurface(geom), 4326)) AS representative_lat,
  ST_X(ST_Transform(ST_PointOnSurface(geom), 4326)) AS representative_lng,
  created_at,
  updated_at
`;

async function assertAutomaticStyleNameAvailable(database, ownerUserId, name, parcelId = null) {
  if (!AUTOMATIC_PARCEL_NAME.test(name || "")) return;
  if (parcelId) {
    const current = await database.query(`
      SELECT parcel_name FROM app.parcels WHERE id = $1 AND owner_user_id = $2;
    `, [parcelId, ownerUserId]);
    if (current.rows[0]?.parcel_name === name) return;
  }
  const occupied = await database.query(`
    SELECT EXISTS (
      SELECT 1 FROM app.parcels
      WHERE owner_user_id = $1 AND parcel_name = $2
        AND ($3::uuid IS NULL OR id <> $3::uuid)
    ) AS occupied;
  `, [ownerUserId, name, parcelId]);
  if (occupied.rows[0]?.occupied) {
    throw createHttpError(409, "ชื่อแปลงนี้ถูกใช้แล้ว กรุณาใช้ชื่ออื่น");
  }
}

async function withOwnerNameWriteLock(ownerUserId, work) {
  const client = await db.pool.connect();
  try {
    await client.query("BEGIN");
    const owner = await client.query("SELECT id FROM app.users WHERE id = $1 FOR UPDATE", [ownerUserId]);
    if (!owner.rows[0]) throw createHttpError(404, PARCEL_NOT_FOUND_MESSAGE);
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

// A preview only: do not create the owner, reserve a name, or advance the counter.
async function suggestParcelName(lineUserId) {
  const subject = normalizeText(lineUserId);
  if (!subject) throw createHttpError(401, AUTH_REQUIRED_MESSAGE);
  const owner = await db.query(`
    SELECT id FROM app.users WHERE line_user_id = $1 LIMIT 1;
  `, [subject]);
  if (!owner.rows[0]) return "แปลงที่ 1";
  return `แปลงที่ ${smallestFreeAutoParcelNumber(await listOwnerAutoParcelNames(db, owner.rows[0].id))}`;
}

function normalizeCreatePayload(payload) {
  const water = validateWaterSources(payload.waterSources, payload.waterSourceOther);
  return {
    geometry: { type: validateGeometry(payload.geometry).type, coordinates: payload.geometry.coordinates },
    parcelName: normalizeText(payload.parcelName), cropType: normalizeText(payload.cropType),
    riceVariety: normalizeText(payload.riceVariety), plantingDate: validateDate(payload.plantingDate),
    note: validateNote(payload.note), ...water,
    recorderRole: payload.recorderRole || null,
    landownerFirstName: payload.recorderRole === "officer" ? appUserService.validateRealName(payload.landownerFirstName) : null,
    landownerLastName: payload.recorderRole === "officer" ? appUserService.validateRealName(payload.landownerLastName) : null,
  };
}

async function createParcel(payload, options = {}) {
  // บันทึกแปลงใน transaction เดียว เพื่อไม่ให้รหัสแปลงกับ geometry หลุดจากกัน
  const geometry = validateGeometry(payload.geometry);
  const parcelName = normalizeText(payload.parcelName);
  const cropType = normalizeText(payload.cropType);
  const riceVariety = normalizeText(payload.riceVariety);
  const plantingDate = validateDate(payload.plantingDate);
  const note = validateNote(payload.note);
  const water = validateWaterSources(payload.waterSources, payload.waterSourceOther);
  const lineUserId = normalizeText(options.lineUserId);
  const userService = options.appUserService || appUserService;
  const requestId = payload.clientRequestId === undefined ? null : createRequests.validateClientRequestId(payload.clientRequestId);
  const fingerprint = requestId ? createRequests.normalizeCreateFingerprint(payload) : null;

  if (!cropType) {
    throw createHttpError(400, "กรุณาระบุชนิดพืช");
  }
  if (!lineUserId) {
    throw createHttpError(401, AUTH_REQUIRED_MESSAGE);
  }

  const geometryJson = JSON.stringify(geometry);
  const client = await db.pool.connect();

  try {
    await client.query("BEGIN");
    const appUser = await userService.findOrCreateLineUser(lineUserId, { client });
    const ownerUserId = validateAppUserId(appUser?.id);
    // Lock the owner before inserting the ledger FK. Otherwise different keys
    // can both hold FK KEY SHARE locks and deadlock upgrading the name lock.
    const counter = await client.query(`
      SELECT next_auto_parcel_name_number
      FROM app.users
      WHERE id = $1
      FOR UPDATE;
    `, [ownerUserId]);
    if (!counter.rows[0]) throw new Error("Parcel owner counter is missing");
    if (requestId) {
      const claim = await createRequests.claimCreateRequest(ownerUserId, requestId, fingerprint, client);
      if (claim.kind === "created") {
        await client.query("COMMIT");
        if (options.onReplay) options.onReplay();
        return claim.parcel;
      }
    }
    const landowner = await appUserService.resolveLandowner(ownerUserId, payload, client);
    let savedParcelName = parcelName;
    if (savedParcelName) {
      await assertAutomaticStyleNameAvailable(client, ownerUserId, savedParcelName);
    } else {
      savedParcelName = `แปลงที่ ${smallestFreeAutoParcelNumber(await listOwnerAutoParcelNames(client, ownerUserId))}`;
    }

    const result = await client.query(
      `
      WITH prepared AS (
        -- แปลง GeoJSON จาก EPSG:4326 ไป EPSG:32647 ก่อนคำนวณพื้นที่จริง
        SELECT ST_Multi(
          ST_CollectionExtract(
            ST_MakeValid(
              ST_Transform(
                ST_SetSRID(ST_GeomFromGeoJSON($1), 4326),
                32647
              )
            ),
            3
          )
        )::geometry(MultiPolygon, 32647) AS geom
      ),
      checked AS (
        SELECT
          geom,
          ST_IsEmpty(geom) AS is_empty,
          ST_IsValid(geom) AS is_valid,
          ST_Area(geom) AS area_sqm
        FROM prepared
      ),
      sequence_value AS MATERIALIZED (
        SELECT geom, nextval('app.parcel_code_seq')::text AS sequence_text
        FROM checked
        WHERE NOT is_empty
          AND is_valid
          AND area_sqm >= $6
      ),
      inserted AS (
        INSERT INTO app.parcels (
          parcel_code,
          parcel_name,
          crop_type,
          rice_variety,
          planting_date,
          note,
          water_sources,
          water_source_other,
          recorder_role, landowner_first_name, landowner_last_name,
          geom,
          owner_user_id
        )
        SELECT
          'PY-' ||
            EXTRACT(YEAR FROM CURRENT_DATE)::text ||
            '-' ||
            LPAD(sequence_text, GREATEST(6, length(sequence_text)), '0'),
          $2,
          $3,
          $4,
          $5::date,
          $8,
          $9::text[],
          $10,
          $11, $12, $13,
          geom,
          $7::uuid
        FROM sequence_value
        RETURNING ${PARCEL_SELECT_FIELDS}
      )
      SELECT
        inserted.*,
        (SELECT is_empty FROM checked) AS was_empty,
        (SELECT is_valid FROM checked) AS was_valid,
        (SELECT area_sqm FROM checked) AS checked_area_sqm
      FROM inserted;
      `,
      [
        geometryJson,
        savedParcelName,
        cropType,
        riceVariety,
        plantingDate,
        MIN_PARCEL_AREA_SQM,
        ownerUserId,
        note,
        water.waterSources,
        water.waterSourceOther,
        landowner.recorderRole, landowner.landownerFirstName, landowner.landownerLastName,
      ],
    );

    if (result.rows.length === 0) {
      const check = await client.query(
        `
        WITH prepared AS (
          SELECT ST_Multi(
            ST_CollectionExtract(
              ST_MakeValid(
                ST_Transform(
                  ST_SetSRID(ST_GeomFromGeoJSON($1), 4326),
                  32647
                )
              ),
              3
            )
          )::geometry(MultiPolygon, 32647) AS geom
        )
        SELECT
          ST_IsEmpty(geom) AS is_empty,
          ST_IsValid(geom) AS is_valid,
          ST_Area(geom) AS area_sqm
        FROM prepared;
        `,
        [geometryJson],
      );

      const row = check.rows[0];
      if (!row || row.is_empty || !row.is_valid) {
        throw createHttpError(400, "ขอบเขตแปลงไม่ถูกต้อง กรุณาวาดใหม่");
      }

      if (Number(row.area_sqm) < MIN_PARCEL_AREA_SQM) {
        throw createHttpError(400, "พื้นที่แปลงมีขนาดเล็กเกินไป กรุณาวาดขอบเขตใหม่");
      }

      throw createHttpError(400, "ไม่สามารถบันทึกแปลงได้ กรุณาลองใหม่");
    }

    const created = result.rows[0];
    await recordActivity(client, { actorUserId: ownerUserId, actorKind: "farmer", action: "parcel.create",
      parcel: { id: created.id, parcelCode: created.parcel_code,
        parcelName: created.parcel_name, ownerUserId } });
    if (requestId) await createRequests.completeCreateRequest(ownerUserId, requestId, result.rows[0].id, client);
    await client.query("COMMIT");
    return mapParcelRow(result.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");

    if (error.statusCode) {
      throw error;
    }

    if (
      error.message.includes("invalid GeoJson") ||
      error.message.includes("Geometry SRID") ||
      error.message.includes("Invalid coordinate") ||
      error.message.includes("transform:") ||
      error.message.includes("parse error")
    ) {
      throw createHttpError(400, "ขอบเขตแปลงไม่ถูกต้อง กรุณาวาดใหม่");
    }

    throw error;
  } finally {
    client.release();
  }
}

async function getOwnedParcelById(id, appUserId, database = db) {
  // UUID ไม่ถูกต้องต้องตัดทิ้งก่อน ไม่ปล่อยให้ PostgreSQL โยน error ดิบ
  const parcelId = validateUuid(id);
  const ownerUserId = validateAppUserId(appUserId);
  const result = await database.query(
    `
    SELECT ${PARCEL_SELECT_FIELDS}
    FROM app.parcels
    WHERE id = $1
      AND owner_user_id = $2;
    `,
    [parcelId, ownerUserId],
  );

  const parcel = mapParcelRow(result.rows[0]);
  if (!parcel) {
    throw createHttpError(404, PARCEL_NOT_FOUND_MESSAGE);
  }

  return parcel;
}

async function listOwnedParcels(appUserId, { limit } = {}) {
  const ownerUserId = validateAppUserId(appUserId);
  const parsedLimit = Number(limit);
  const safeLimit = Number.isInteger(parsedLimit)
    ? Math.min(Math.max(parsedLimit, 1), MAX_LIMIT)
    : DEFAULT_LIMIT;
  const result = await db.query(
    `
    SELECT ${PARCEL_SELECT_FIELDS}
    FROM app.parcels
    WHERE owner_user_id = $1
    ORDER BY created_at DESC, id DESC
    LIMIT $2;
    `,
    [ownerUserId, safeLimit],
  );

  return result.rows.map(mapParcelRow);
}

async function deleteOwnedParcel(id, appUserId, cleanup, databaseClient) {
  const parcelId = validateUuid(id);
  const ownerUserId = validateAppUserId(appUserId);
  if (!cleanup || typeof cleanup.parcelCode !== "string" ||
    !/^[A-Za-z0-9_-]{1,30}$/.test(cleanup.parcelCode) ||
    !Array.isArray(cleanup.fileIds) || cleanup.fileIds.length > 100 ||
    cleanup.fileIds.some((fileId) => typeof fileId !== "string" || !/^[A-Za-z0-9_-]+$/.test(fileId)) ||
    new Set(cleanup.fileIds).size !== cleanup.fileIds.length) {
    throw createHttpError(503, "ไม่สามารถเตรียมข้อมูลลบรูปภาพแปลงได้");
  }
  const client = databaseClient || await db.pool.connect();
  try {
    await client.query("BEGIN");
    const snapshot = await readParcelSnapshot(client, parcelId);
    if (!snapshot || snapshot.owner_user_id !== ownerUserId || snapshot.parcel_code !== cleanup.parcelCode) {
      throw createHttpError(404, PARCEL_NOT_FOUND_MESSAGE);
    }
    const result = await client.query(`
      DELETE FROM app.parcels
      WHERE id = $1 AND owner_user_id = $2 AND parcel_code = $3
      RETURNING id;
    `, [parcelId, ownerUserId, cleanup.parcelCode]);
    if (result.rows.length === 0) throw createHttpError(404, PARCEL_NOT_FOUND_MESSAGE);
    const queued = await client.query(`
      INSERT INTO app.cleanup_jobs (parcel_id, parcel_code, remaining_file_ids, hold_until, archive_purged)
      VALUES ($1, $2, $3::text[], now() + ($4::int * interval '1 day'), false)
      RETURNING id;
    `, [parcelId, cleanup.parcelCode, cleanup.fileIds, CLEANUP_HOLD_DAYS]);
    await recordActivity(client, { actorUserId: ownerUserId, actorKind: "farmer", action: "parcel.delete",
      parcel: { id: snapshot.id, parcelCode: snapshot.parcel_code,
        parcelName: snapshot.parcel_name, ownerUserId: snapshot.owner_user_id }, snapshot });
    await client.query("COMMIT");
    return queued.rows[0].id;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    if (!databaseClient) client.release();
  }
}

async function updateOwnedParcelQuery(id, payload, appUserId, database = db) {
  const parcelId = validateUuid(id);
  const ownerUserId = validateAppUserId(appUserId);
  const hasParcelName = Object.prototype.hasOwnProperty.call(payload, "parcelName");
  const hasCropType = Object.prototype.hasOwnProperty.call(payload, "cropType");
  const hasRiceVariety = Object.prototype.hasOwnProperty.call(payload, "riceVariety");
  const hasPlantingDate = Object.prototype.hasOwnProperty.call(payload, "plantingDate");
  const hasNote = Object.prototype.hasOwnProperty.call(payload, "note");
  const hasGeometry = Object.prototype.hasOwnProperty.call(payload, "geometry");
  const hasWater = Object.prototype.hasOwnProperty.call(payload, "waterSources");
  if (!hasWater && Object.prototype.hasOwnProperty.call(payload, "waterSourceOther")) {
    throw createHttpError(400, "กรุณาส่งรายการแหล่งน้ำพร้อมรายละเอียด");
  }
  const water = hasWater ? validateWaterSources(payload.waterSources, payload.waterSourceOther) : null;
  const hasOwner = ["recorderRole", "landownerFirstName", "landownerLastName"].some(key => Object.prototype.hasOwnProperty.call(payload, key));
  const landowner = hasOwner ? await appUserService.resolveLandowner(ownerUserId, payload, database) : null;

  if (!hasParcelName && !hasCropType && !hasRiceVariety && !hasPlantingDate && !hasNote && !hasGeometry && !hasWater && !hasOwner) {
    throw createHttpError(400, "ไม่มีข้อมูลสำหรับแก้ไข");
  }

  const parcelName = hasParcelName ? normalizeText(payload.parcelName) : null;
  const cropType = hasCropType ? normalizeText(payload.cropType) : null;
  const riceVariety = hasRiceVariety ? normalizeText(payload.riceVariety) : null;
  const plantingDate = hasPlantingDate ? validateDate(payload.plantingDate) : null;
  const note = hasNote ? validateNote(payload.note) : null;
  const geometry = hasGeometry ? validateGeometry(payload.geometry) : null;

  if (hasCropType && !cropType) {
    throw createHttpError(400, "กรุณาระบุชนิดพืช");
  }

  if (hasGeometry) {
    const geometryJson = JSON.stringify(geometry);
    try {
      const result = await database.query(
        `
        WITH matched AS (
          SELECT id
          FROM app.parcels
          WHERE id = $1
            AND owner_user_id = $11
        ),
        prepared AS (
          SELECT ST_Multi(
            ST_CollectionExtract(
              ST_MakeValid(
                ST_Transform(
                  ST_SetSRID(ST_GeomFromGeoJSON($10), 4326),
                  32647
                )
              ),
              3
            )
          )::geometry(MultiPolygon, 32647) AS geom
        ),
        checked AS (
          SELECT
            geom,
            ST_IsEmpty(geom) AS is_empty,
            ST_IsValid(geom) AS is_valid,
            ST_Area(geom) AS area_sqm
          FROM prepared
        ),
        updated AS (
          UPDATE app.parcels
          SET
            parcel_name = CASE WHEN $2 THEN $3 ELSE parcel_name END,
            crop_type = CASE WHEN $4 THEN $5 ELSE crop_type END,
            rice_variety = CASE WHEN $6 THEN $7 ELSE rice_variety END,
            planting_date = CASE WHEN $8 THEN $9::date ELSE planting_date END,
            note = CASE WHEN $13 THEN $14 ELSE note END,
            water_sources = CASE WHEN $15 THEN $16::text[] ELSE water_sources END,
            water_source_other = CASE WHEN $15 THEN $17 ELSE water_source_other END,
            recorder_role = CASE WHEN $18 THEN $19 ELSE recorder_role END,
            landowner_first_name = CASE WHEN $18 THEN $20 ELSE landowner_first_name END,
            landowner_last_name = CASE WHEN $18 THEN $21 ELSE landowner_last_name END,
            geom = checked.geom,
            updated_at = now()
          FROM checked, matched
          WHERE app.parcels.id = matched.id
            AND NOT checked.is_empty
            AND checked.is_valid
            AND checked.area_sqm >= $12
          RETURNING app.parcels.id, app.parcels.water_sources, app.parcels.water_source_other, app.parcels.recorder_role, app.parcels.landowner_first_name, app.parcels.landowner_last_name
        )
        SELECT
          app.parcels.id,
          app.parcels.parcel_code,
          app.parcels.parcel_name,
          app.parcels.crop_type,
          app.parcels.rice_variety,
          to_char(app.parcels.planting_date, 'YYYY-MM-DD') AS planting_date,
          app.parcels.note,
          updated.recorder_role, updated.landowner_first_name, updated.landowner_last_name,
          updated.water_sources,
          updated.water_source_other,
          ROUND(ST_Area(app.parcels.geom)::numeric, 2) AS area_sqm,
          ROUND((ST_Area(app.parcels.geom) / 1600.0)::numeric, 2) AS area_rai,
          ST_AsGeoJSON(ST_Transform(app.parcels.geom, 4326))::json AS geometry,
          ST_Y(ST_Transform(ST_PointOnSurface(app.parcels.geom), 4326)) AS representative_lat,
          ST_X(ST_Transform(ST_PointOnSurface(app.parcels.geom), 4326)) AS representative_lng,
          app.parcels.created_at,
          app.parcels.updated_at,
          checked.is_empty AS was_empty,
          checked.is_valid AS was_valid,
          checked.area_sqm AS checked_area_sqm,
          (SELECT COUNT(*)::int FROM matched) AS matched_count
        FROM checked
        LEFT JOIN updated ON true
        LEFT JOIN app.parcels ON app.parcels.id = updated.id;
        `,
        [
          parcelId,
          hasParcelName,
          parcelName,
          hasCropType,
          cropType,
          hasRiceVariety,
          riceVariety,
          hasPlantingDate,
          plantingDate,
          geometryJson,
          ownerUserId,
          MIN_PARCEL_AREA_SQM,
          hasNote,
          note,
          hasWater,
          water?.waterSources || [],
          water?.waterSourceOther || null,
          hasOwner, landowner?.recorderRole || null, landowner?.landownerFirstName || null, landowner?.landownerLastName || null,
        ],
      );

      const row = result.rows[0];
      const parcel = row && row.id ? mapParcelRow(row) : null;
      if (parcel) {
        return parcel;
      }

      if (!row || Number(row.matched_count) === 0) {
        throw createHttpError(404, PARCEL_NOT_FOUND_MESSAGE);
      }

      if (row.was_empty || !row.was_valid) {
        throw createHttpError(400, "ขอบเขตแปลงไม่ถูกต้อง กรุณาวาดใหม่");
      }

      if (Number(row.checked_area_sqm) < MIN_PARCEL_AREA_SQM) {
        throw createHttpError(400, "พื้นที่แปลงมีขนาดเล็กเกินไป กรุณาวาดขอบเขตใหม่");
      }

      throw createHttpError(400, "ไม่สามารถบันทึกขอบเขตแปลงได้ กรุณาลองใหม่");
    } catch (error) {
      if (error.statusCode) {
        throw error;
      }

      if (
        error.message.includes("invalid GeoJson") ||
        error.message.includes("Geometry SRID") ||
        error.message.includes("Invalid coordinate") ||
        error.message.includes("transform:") ||
        error.message.includes("parse error")
      ) {
        throw createHttpError(400, "ขอบเขตแปลงไม่ถูกต้อง กรุณาวาดใหม่");
      }

      throw error;
    }
  }

  const result = await database.query(
    `
    UPDATE app.parcels
    SET
      parcel_name = CASE WHEN $2 THEN $3 ELSE parcel_name END,
      crop_type = CASE WHEN $4 THEN $5 ELSE crop_type END,
      rice_variety = CASE WHEN $6 THEN $7 ELSE rice_variety END,
      planting_date = CASE WHEN $8 THEN $9::date ELSE planting_date END,
      note = CASE WHEN $11 THEN $12 ELSE note END,
      water_sources = CASE WHEN $13 THEN $14::text[] ELSE water_sources END,
      water_source_other = CASE WHEN $13 THEN $15 ELSE water_source_other END,
      recorder_role = CASE WHEN $16 THEN $17 ELSE recorder_role END,
      landowner_first_name = CASE WHEN $16 THEN $18 ELSE landowner_first_name END,
      landowner_last_name = CASE WHEN $16 THEN $19 ELSE landowner_last_name END,
      updated_at = now()
    WHERE id = $1
      AND owner_user_id = $10
    RETURNING ${PARCEL_SELECT_FIELDS};
    `,
    [
      parcelId,
      hasParcelName,
      parcelName,
      hasCropType,
      cropType,
      hasRiceVariety,
      riceVariety,
      hasPlantingDate,
      plantingDate,
      ownerUserId,
      hasNote,
      note,
      hasWater,
      water?.waterSources || [],
      water?.waterSourceOther || null,
      hasOwner, landowner?.recorderRole || null, landowner?.landownerFirstName || null, landowner?.landownerLastName || null,
    ],
  );

  const parcel = mapParcelRow(result.rows[0]);
  if (!parcel) {
    throw createHttpError(404, PARCEL_NOT_FOUND_MESSAGE);
  }

  return parcel;
}

async function updateOwnedParcel(id, payload, appUserId, databaseClient) {
  const parcelId = validateUuid(id);
  const ownerUserId = validateAppUserId(appUserId);
  if (databaseClient) {
    if (Object.prototype.hasOwnProperty.call(payload, "parcelName")) {
      const owner = await databaseClient.query("SELECT id FROM app.users WHERE id = $1 FOR UPDATE", [ownerUserId]);
      if (!owner.rows[0]) throw createHttpError(404, PARCEL_NOT_FOUND_MESSAGE);
      await assertAutomaticStyleNameAvailable(databaseClient, ownerUserId,
        normalizeText(payload.parcelName), parcelId);
    }
    return updateOwnedParcelQuery(parcelId, payload, ownerUserId, databaseClient);
  }
  if (!Object.prototype.hasOwnProperty.call(payload, "parcelName")) {
    return updateOwnedParcelQuery(parcelId, payload, ownerUserId);
  }
  return withOwnerNameWriteLock(ownerUserId, async (client) => {
    await assertAutomaticStyleNameAvailable(client, ownerUserId,
      normalizeText(payload.parcelName), parcelId);
    return updateOwnedParcelQuery(parcelId, payload, ownerUserId, client);
  });
}

async function getOwnedParcelAnalysisInput(id, appUserId) {
  const parcelId = validateUuid(id);
  const ownerUserId = validateAppUserId(appUserId);
  const result = await db.query(
    `
    SELECT
      id,
      COALESCE(NULLIF(parcel_name, ''), parcel_code) AS analysis_name,
      ST_AsGeoJSON(ST_Transform(geom, 4326))::json AS geometry
    FROM app.parcels
    WHERE id = $1
      AND owner_user_id = $2;
    `,
    [parcelId, ownerUserId],
  );

  const row = result.rows[0];
  if (!row) {
    throw createHttpError(404, PARCEL_NOT_FOUND_MESSAGE);
  }

  return {
    id: row.id,
    name: row.analysis_name,
    geometry: row.geometry,
  };
}

async function withParcelMutationLock(id, work) {
  const parcelId = validateUuid(id);
  const client = await db.pool.connect();
  let locked = false;
  try {
    await client.query("SELECT pg_advisory_lock(hashtextextended($1::text, 0))", [parcelId]);
    locked = true;
    return await work(client);
  } finally {
    try {
      if (locked) await client.query("SELECT pg_advisory_unlock(hashtextextended($1::text, 0))", [parcelId]);
    } finally {
      client.release();
    }
  }
}

async function listNearbyOutlines(userId, bbox) {
  if (typeof bbox !== "string" || !/^[-0-9.,]+$/.test(bbox)) throw createHttpError(400, "ขอบเขตแผนที่ไม่ถูกต้อง");
  if (bbox.split(",").some(part => !part)) throw createHttpError(400, "ขอบเขตแผนที่ไม่ถูกต้อง");
  const bounds = bbox.split(",").map(Number);
  const [west, south, east, north] = bounds;
  if (bounds.length !== 4 || !bounds.every(Number.isFinite) || west < -180 || east > 180 || south < -85 || north > 85 || west >= east || south >= north || east - west > 1 || north - south > 1) {
    throw createHttpError(400, "กรุณาซูมเข้าเพื่อดูขอบเขตแปลง");
  }
  const result = await db.query(`
    SELECT ST_AsGeoJSON(ST_Transform(geom, 4326))::json AS geometry
    FROM app.parcels
    WHERE owner_user_id <> $1 AND ST_Intersects(geom, ST_Transform(ST_MakeEnvelope($2,$3,$4,$5,4326),32647))
    ORDER BY id LIMIT 501`, [validateAppUserId(userId), west, south, east, north]);
  return { type: "FeatureCollection", features: result.rows.slice(0,500).map(row => ({ type: "Feature", properties: {}, geometry: row.geometry })), truncated: result.rows.length > 500 };
}

module.exports = {
  CLEANUP_HOLD_DAYS,
  listNearbyOutlines,
  suggestParcelName,
  createParcel,
  getOwnedParcelById,
  listOwnedParcels,
  updateOwnedParcel,
  deleteOwnedParcel,
  getOwnedParcelAnalysisInput,
  withParcelMutationLock,
  _private: {
    normalizeCreatePayload,
    mapParcelRow,
    normalizeText,
    smallestFreeAutoParcelNumber,
    listOwnerAutoParcelNames,
    validateDate,
    validateWaterSources,
    validateGeometry,
    validateUuid,
    validateNote,
    updateOwnedParcelQuery,
    assertAutomaticStyleNameAvailable,
  },
};
