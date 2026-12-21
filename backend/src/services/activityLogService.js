const PARCEL_FIELDS = Object.freeze([
  ["parcel_name", "parcelName"],
  ["crop_type", "cropType"],
  ["rice_variety", "riceVariety"],
  ["planting_date", "plantingDate"],
  ["note", "note"],
  ["water_sources", "waterSources"],
  ["water_source_other", "waterSourceOther"],
  ["landowner_first_name", "landownerFirstName"],
  ["landowner_last_name", "landownerLastName"],
]);

function valueFor(row, snake, camel) {
  const value = Object.prototype.hasOwnProperty.call(row || {}, snake) ? row[snake] : row?.[camel];
  if (snake === "planting_date" && value instanceof Date) return value.toISOString().slice(0, 10);
  if (snake === "planting_date" && typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return value.slice(0, 10);
  }
  return value === undefined ? null : value;
}

function sameValue(left, right) {
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length &&
      left.every((value, index) => value === right[index]);
  }
  return Object.is(left, right);
}

function diffParcelFields(before, after) {
  const changes = {};
  for (const [snake, camel] of PARCEL_FIELDS) {
    const from = valueFor(before, snake, camel);
    const to = valueFor(after, snake, camel);
    if (!sameValue(from, to)) changes[snake] = { from, to };
  }
  return Object.keys(changes).length ? changes : null;
}

async function recordActivity(client, entry) {
  if (!client || typeof client.query !== "function") throw new TypeError("Activity log database client is required");
  const parcel = entry.parcel || {};
  const params = [
    entry.actorUserId ?? null,
    entry.actorKind,
    entry.action,
    parcel.id ?? null,
    parcel.parcelCode ?? null,
    parcel.parcelName ?? null,
    parcel.ownerUserId ?? null,
    entry.changes == null ? null : JSON.stringify(entry.changes),
    entry.snapshot == null ? null : JSON.stringify(entry.snapshot),
    entry.photoCount ?? null,
    entry.targetUserId ?? null,
  ];
  await client.query(`
    INSERT INTO app.activity_log (
      actor_user_id, actor_kind, action, parcel_id, parcel_code, parcel_name,
      owner_user_id, changes, snapshot, photo_count, target_user_id
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10, $11);
  `, params);
}

async function recordActivityBestEffort(database, entry, logger = console) {
  try {
    await recordActivity(database, entry);
    return true;
  } catch {
    logger.warn?.("activity-log-write-failed", {
      action: entry.action,
      parcelId: entry.parcel?.id ?? null,
    });
    return false;
  }
}

async function readParcelSnapshot(client, parcelId) {
  const result = await client.query(`
    SELECT id, parcel_code, parcel_name, crop_type, rice_variety,
      planting_date::text AS planting_date, note, water_sources, water_source_other,
      recorder_role, landowner_first_name, landowner_last_name, owner_user_id,
      ST_AsEWKT(geom) AS geom_ewkt, created_at, updated_at
    FROM app.parcels
    WHERE id = $1;
  `, [parcelId]);
  const row = result.rows[0];
  if (!row) return null;
  const { geom_ewkt: geom, ...parcel } = row;
  return { ...parcel, geom, snapshot_version: 1 };
}

async function purgeExpiredSnapshots(database, { limit = 500 } = {}) {
  const safeLimit = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 500) : 500;
  const result = await database.query(`
    WITH expired AS (
      SELECT id
      FROM app.activity_log
      WHERE snapshot IS NOT NULL AND at < now() - interval '90 days'
      ORDER BY id
      FOR UPDATE SKIP LOCKED
      LIMIT $1
    )
    UPDATE app.activity_log AS activity
    SET snapshot = NULL
    FROM expired
    WHERE activity.id = expired.id
    RETURNING activity.id;
  `, [safeLimit]);
  return result.rowCount ?? result.rows?.length ?? 0;
}

module.exports = { diffParcelFields, recordActivity, recordActivityBestEffort,
  readParcelSnapshot, purgeExpiredSnapshots };
