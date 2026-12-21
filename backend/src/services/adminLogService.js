const db = require("../config/database");
const parcelService = require("./parcelService");
const parcelEditService = require("./parcelPhotoEditService");
const parcelMirrorService = require("./parcelMirrorService");
const activityLog = require("./activityLogService");
const adminParcelService = require("./adminParcelService");
const createHttpError = require("../utils/httpError");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 50;
const REVERT_FIELDS = Object.freeze({
  parcel_name: "parcelName",
  crop_type: "cropType",
  rice_variety: "riceVariety",
  planting_date: "plantingDate",
  note: "note",
  water_sources: "waterSources",
  water_source_other: "waterSourceOther",
  landowner_first_name: "landownerFirstName",
  landowner_last_name: "landownerLastName",
});

function parseCursor(value) {
  if (!value) return null;
  try {
    const decoded = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    if (!decoded || !/^\d+$/.test(String(decoded.id)) || !Number.isFinite(Date.parse(decoded.at))) throw new Error("invalid");
    return { at: new Date(decoded.at).toISOString(), id: String(decoded.id) };
  } catch {
    throw createHttpError(400, "ตำแหน่งหน้าประวัติไม่ถูกต้อง");
  }
}

function encodeCursor(row) {
  return Buffer.from(JSON.stringify({ at: new Date(row.at).toISOString(), id: String(row.id) }), "utf8")
    .toString("base64url");
}

function limitValue(value) {
  const number = Number(value ?? DEFAULT_LIMIT);
  return Number.isInteger(number) && number > 0 ? Math.min(number, MAX_LIMIT) : DEFAULT_LIMIT;
}

function mapEntry(row) {
  return {
    id: String(row.id),
    at: row.at,
    action: row.action,
    actorKind: row.actor_kind,
    actor: {
      displayName: row.actor_display_name || "",
      firstName: row.actor_first_name || "",
      lastName: row.actor_last_name || "",
    },
    parcel: row.parcel_id ? { id: row.parcel_id, parcelCode: row.parcel_code || "", parcelName: row.parcel_name || "" } : null,
    changes: row.changes || null,
    photoCount: row.photo_count ?? null,
    target: row.target_first_name || row.target_last_name ? {
      firstName: row.target_first_name || "", lastName: row.target_last_name || "",
    } : null,
    restoreDeleteLogId: row.restore_delete_log_id == null ? null : String(row.restore_delete_log_id),
  };
}

async function listLog(database = db, options = {}) {
  const conditions = [];
  const params = [];
  if (options.action) {
    if (typeof options.action !== "string" || options.action.length > 80) throw createHttpError(400, "ตัวกรองประวัติไม่ถูกต้อง");
    params.push(options.action);
    conditions.push(`log.action = $${params.length}`);
  }
  if (options.actorKind) {
    if (!["farmer", "admin", "system"].includes(options.actorKind)) throw createHttpError(400, "ตัวกรองประวัติไม่ถูกต้อง");
    params.push(options.actorKind);
    conditions.push(`log.actor_kind = $${params.length}`);
  }
  if (options.parcel) {
    if (typeof options.parcel !== "string") throw createHttpError(400, "ตัวกรองแปลงไม่ถูกต้อง");
    params.push(`%${options.parcel.trim().slice(0, 120)}%`);
    conditions.push(`(log.parcel_code ILIKE $${params.length} OR log.parcel_name ILIKE $${params.length})`);
  }
  const cursor = parseCursor(options.cursor);
  if (cursor) {
    params.push(cursor.at, cursor.id);
    conditions.push(`(log.at, log.id) < ($${params.length - 1}::timestamptz, $${params.length}::bigint)`);
  }
  params.push("parcel.restore", "parcel.delete");
  const restoreActionParameter = `$${params.length - 1}`;
  const deleteActionParameter = `$${params.length}`;
  params.push(limitValue(options.limit) + 1);
  const result = await database.query(`
    SELECT log.id, log.at, log.actor_kind, log.action, log.parcel_id,
      log.parcel_code, log.parcel_name, log.changes, log.photo_count,
      log.target_user_id, actor.display_name AS actor_display_name,
      actor.first_name AS actor_first_name, actor.last_name AS actor_last_name,
      target.first_name AS target_first_name, target.last_name AS target_last_name,
      CASE WHEN log.action = ${restoreActionParameter} THEN (
        SELECT deleted.id
        FROM app.activity_log AS deleted
        WHERE deleted.parcel_id = log.parcel_id
          AND deleted.action = ${deleteActionParameter}
          AND (deleted.at, deleted.id) < (log.at, log.id)
        ORDER BY deleted.at DESC, deleted.id DESC
        LIMIT 1
      ) ELSE NULL END AS restore_delete_log_id
    FROM app.activity_log AS log
    LEFT JOIN app.users AS actor ON actor.id = log.actor_user_id
    LEFT JOIN app.users AS target ON target.id = log.target_user_id
    ${conditions.length ? `WHERE ${conditions.join(" AND ")}` : ""}
    ORDER BY log.at DESC, log.id DESC
    LIMIT $${params.length};
  `, params);
  const limit = limitValue(options.limit);
  const rows = result.rows.slice(0, limit);
  return { entries: rows.map(mapEntry), nextCursor: result.rows.length > limit ? encodeCursor(rows.at(-1)) : null };
}

function valuesEqual(left, right) {
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length &&
      left.every((value, index) => value === right[index]);
  }
  return Object.is(left, right);
}

async function revertUpdate(database = db, logId, adminUserId, google, dependencies = {}) {
  if (!/^\d+$/.test(String(logId || ""))) throw createHttpError(400, "รายการประวัติไม่ถูกต้อง");
  if (typeof adminUserId !== "string" || !UUID.test(adminUserId)) throw createHttpError(400, "ข้อมูลผู้ดูแลไม่ถูกต้อง");
  const actorUserId = adminUserId;
  const record = await database.query(`
    SELECT id, action, parcel_id, parcel_code, parcel_name, owner_user_id, changes
    FROM app.activity_log WHERE id = $1::bigint LIMIT 1;
  `, [String(logId)]);
  const logRow = record.rows[0];
  if (!logRow) throw createHttpError(404, "ไม่พบรายการประวัติ");
  if (logRow.action !== "parcel.update") throw createHttpError(409, "รายการนี้ย้อนกลับไม่ได้");
  if (!logRow.changes || typeof logRow.changes !== "object" || Array.isArray(logRow.changes) ||
    Object.keys(logRow.changes).some((field) => !REVERT_FIELDS[field])) {
    throw createHttpError(409, "รายการนี้ย้อนกลับไม่ได้");
  }
  const parcelId = parcelService._private.validateUuid(logRow.parcel_id);
  const withLock = dependencies.withMutationLock || parcelService.withParcelMutationLock;
  const assertNoSavedEdit = dependencies.assertNoSavedEdit || parcelEditService.assertNoSavedEdit;
  const mirrorUser = dependencies.mirrorUser || parcelMirrorService.mirrorUser;
  const mirrorParcel = dependencies.mirrorParcel || parcelMirrorService.mirrorParcel;
  let parcel;
  let mirrorPending = false;
  await withLock(parcelId, async (client) => {
    await assertNoSavedEdit(parcelId, client);
    await client.query("BEGIN");
    let ownerUserId;
    try {
      const before = await activityLog.readParcelSnapshot(client, parcelId);
      if (!before) throw createHttpError(409, "มีการแก้ไขหลังจากนี้แล้ว");
      ownerUserId = before.owner_user_id;
      const payload = Object.fromEntries(Object.entries(REVERT_FIELDS)
        .map(([field, payloadField]) => [payloadField, before[field]]));
      for (const [field, change] of Object.entries(logRow.changes)) {
        if (!change || typeof change !== "object" || !Object.prototype.hasOwnProperty.call(change, "from") ||
          !Object.prototype.hasOwnProperty.call(change, "to") || !valuesEqual(before[field], change.to)) {
          throw createHttpError(409, "มีการแก้ไขหลังจากนี้แล้ว");
        }
        payload[REVERT_FIELDS[field]] = change.from;
      }
      let normalized;
      try {
        normalized = adminParcelService._private.normalizeAdminPayload(payload);
      } catch (error) {
        if (error.statusCode === 400) {
          throw createHttpError(409, "ย้อนการแก้นี้ไม่ได้ เพราะค่าเดิมไม่ผ่านเกณฑ์ปัจจุบัน");
        }
        throw error;
      }
      if (Object.prototype.hasOwnProperty.call(normalized, "parcelName")) {
        const owner = await client.query("SELECT id FROM app.users WHERE id = $1 FOR UPDATE", [ownerUserId]);
        if (!owner.rows[0]) throw createHttpError(409, "มีการแก้ไขหลังจากนี้แล้ว");
        await parcelService._private.assertAutomaticStyleNameAvailable(client, ownerUserId,
          normalized.parcelName, parcelId);
      }
      parcel = await adminParcelService._private.updateAdminRecord(client, parcelId, ownerUserId, normalized);
      const after = await activityLog.readParcelSnapshot(client, parcelId);
      const changes = activityLog.diffParcelFields(before, after);
      if (changes) await activityLog.recordActivity(client, {
        actorUserId, actorKind: "admin", action: "parcel.revert",
        parcel: { id: parcel.id, parcelCode: parcel.parcelCode,
          parcelName: parcel.parcelName, ownerUserId }, changes,
      });
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
    if (google?.enabled) {
      let mirrored = false;
      await parcelMirrorService.bestEffortMirror("parcel", "admin-revert", { parcelId }, async () => {
        await mirrorUser(ownerUserId, google, client);
        await mirrorParcel(parcelId, google, client);
        mirrored = true;
      });
      mirrorPending = !mirrored;
    }
  });
  return { parcel, mirrorPending };
}

module.exports = { listLog, revertUpdate, _private: { parseCursor, encodeCursor, mapEntry, valuesEqual } };
