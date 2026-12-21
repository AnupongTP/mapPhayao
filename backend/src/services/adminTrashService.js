const crypto = require("node:crypto");
const db = require("../config/database");
const parcelService = require("./parcelService");
const parcelEditService = require("./parcelPhotoEditService");
const parcelMirrorService = require("./parcelMirrorService");
const activityLog = require("./activityLogService");
const createHttpError = require("../utils/httpError");

const DAY_MS = 24 * 60 * 60 * 1000;
const SNAPSHOT_DAYS = 90;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function photoKey(parcelCode, linkImage) {
  return crypto.createHash("sha256").update(`${parcelCode}\n${linkImage}`, "utf8").digest("hex").slice(0, 32);
}

function safeSnapshot(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || value.snapshot_version !== 1) return null;
  return {
    id: value.id,
    parcelCode: value.parcel_code,
    parcelName: value.parcel_name || "",
    cropType: value.crop_type || "",
    riceVariety: value.rice_variety || "",
    plantingDate: value.planting_date || null,
    note: value.note || "",
    waterSources: Array.isArray(value.water_sources) ? value.water_sources : [],
    waterSourceOther: value.water_source_other || "",
    recorderRole: value.recorder_role || "",
    landownerFirstName: value.landowner_first_name || "",
    landownerLastName: value.landowner_last_name || "",
    createdAt: value.created_at,
    updatedAt: value.updated_at,
  };
}

function remainingDays(until, now) {
  const time = Date.parse(until);
  if (!Number.isFinite(time)) return 0;
  return Math.max(0, Math.ceil((time - now.getTime()) / DAY_MS));
}

async function listTrash(database = db, google, now = new Date()) {
  const nowDate = now instanceof Date ? now : new Date(now);
  const parcelResult = await database.query(`
    SELECT log.id AS log_id, log.at AS deleted_at, log.parcel_id, log.parcel_code,
      log.parcel_name, log.snapshot, job.id AS job_id, job.status AS job_status,
      job.hold_until, job.archive_purged, job.remaining_file_ids
    FROM app.activity_log AS log
    LEFT JOIN LATERAL (
      SELECT id, status, hold_until, archive_purged, remaining_file_ids
      FROM app.cleanup_jobs
      WHERE parcel_id = log.parcel_id AND job_type = 'parcel_deletion'
      ORDER BY created_at DESC
      LIMIT 1
    ) AS job ON true
    WHERE log.action = 'parcel.delete' AND log.snapshot IS NOT NULL
      AND log.at >= now() - ($1::int * interval '1 day')
      AND NOT EXISTS (
        SELECT 1 FROM app.activity_log AS restored
        WHERE restored.parcel_id = log.parcel_id AND restored.action = 'parcel.restore'
          AND restored.at > log.at
      )
    ORDER BY log.at DESC, log.id DESC;
  `, [SNAPSHOT_DAYS]);
  const parcels = parcelResult.rows.map((row) => {
    const parcel = safeSnapshot(row.snapshot);
    const holdTime = Date.parse(row.hold_until);
    const withPhotos = row.job_status === "pending" && row.archive_purged === false &&
      Number.isFinite(holdTime) && holdTime > nowDate.getTime();
    const dataOnly = row.job_status === "completed" && row.archive_purged === true;
    const restoreKind = withPhotos ? "with_photos" : dataOnly ? "data_only" : "purging";
    return {
      id: String(row.log_id),
      deletedAt: row.deleted_at,
      parcel,
      restoreKind,
      daysLeft: withPhotos ? remainingDays(row.hold_until, nowDate) :
        dataOnly ? remainingDays(new Date(Date.parse(row.deleted_at) + SNAPSHOT_DAYS * DAY_MS), nowDate) : 0,
      canRestore: withPhotos || dataOnly,
      jobStatus: row.job_status || "missing",
    };
  }).filter((row) => row.parcel);

  if (!google?.enabled || typeof google.listDeletedPhotos !== "function") return { parcels, photos: [] };
  const [deletedRows, jobs] = await Promise.all([
    google.listDeletedPhotos(),
    database.query(`
      SELECT id, parcel_id, parcel_code, status, hold_until, archive_purged,
        remaining_file_ids, archived_file_ids
      FROM app.cleanup_jobs WHERE job_type = 'photo_deletion' AND hold_until IS NOT NULL;
    `),
  ]);
  const photos = [];
  for (const item of deletedRows) {
    if (!item || typeof item.parcelCode !== "string" || typeof item.linkImage !== "string" ||
      typeof item.fileId !== "string" || !/^[A-Za-z0-9_-]+$/.test(item.fileId)) continue;
    const job = jobs.rows.find((row) => row.parcel_code === item.parcelCode &&
      (row.archived_file_ids || []).includes(item.fileId));
    if (!job) continue;
    const holdTime = Date.parse(job.hold_until);
    photos.push({
      key: photoKey(item.parcelCode, item.linkImage),
      parcelCode: item.parcelCode,
      fileName: item.fileName,
      deletedAt: item.deletedAt,
      daysLeft: job.status === "pending" && !job.archive_purged && holdTime > nowDate.getTime()
        ? remainingDays(job.hold_until, nowDate) : 0,
      canRestore: job.status === "pending" && !job.archive_purged && holdTime > nowDate.getTime(),
    });
  }
  return { parcels, photos };
}

function valuesToInsert(snapshot) {
  const safe = safeSnapshot(snapshot);
  if (!safe || !UUID.test(safe.id || "") || !UUID.test(snapshot.owner_user_id || "") ||
    typeof snapshot.geom !== "string" || !/^SRID=32647;MULTIPOLYGON\s*\(/i.test(snapshot.geom)) {
    throw createHttpError(409, "ข้อมูลสำรองแปลงไม่สมบูรณ์");
  }
  return [snapshot.id, snapshot.owner_user_id, snapshot.parcel_code, snapshot.parcel_name,
    snapshot.crop_type, snapshot.rice_variety, snapshot.planting_date, snapshot.note,
    snapshot.water_sources || [], snapshot.water_source_other, snapshot.recorder_role,
    snapshot.landowner_first_name, snapshot.landowner_last_name, snapshot.geom,
    snapshot.created_at, snapshot.updated_at];
}

async function findDeleteLog(database, logId) {
  if (!/^\d+$/.test(String(logId || ""))) throw createHttpError(400, "รายการถังขยะไม่ถูกต้อง");
  const result = await database.query(`
    SELECT id, at, action, parcel_id, parcel_code, parcel_name, owner_user_id, snapshot
    FROM app.activity_log WHERE id = $1::bigint LIMIT 1;
  `, [String(logId)]);
  const row = result.rows[0];
  if (!row || row.action !== "parcel.delete" || !row.snapshot) throw createHttpError(404, "ไม่พบรายการในถังขยะ");
  if (Date.parse(row.at) < Date.now() - SNAPSHOT_DAYS * DAY_MS) throw createHttpError(404, "ไม่พบรายการในถังขยะ");
  return row;
}

async function restoreParcel(database = db, logId, adminUserId, google, dependencies = {}) {
  if (typeof adminUserId !== "string" || !UUID.test(adminUserId)) throw createHttpError(400, "ข้อมูลผู้ดูแลไม่ถูกต้อง");
  const initial = await findDeleteLog(database, logId);
  const parcelId = parcelService._private.validateUuid(initial.parcel_id);
  const withLock = dependencies.withMutationLock || parcelService.withParcelMutationLock;
  let restoredParcel;
  let sheetPending = false;
  await withLock(parcelId, async (client) => {
    await client.query("BEGIN");
    try {
      const selected = await client.query(`
        SELECT id, at, action, parcel_id, parcel_code, parcel_name, owner_user_id, snapshot
        FROM app.activity_log WHERE id = $1::bigint FOR UPDATE;
      `, [String(logId)]);
      const logRow = selected.rows[0];
      if (!logRow || logRow.action !== "parcel.delete" || !logRow.snapshot) throw createHttpError(404, "ไม่พบรายการในถังขยะ");
      if (Date.parse(logRow.at) < Date.now() - SNAPSHOT_DAYS * DAY_MS) throw createHttpError(404, "ไม่พบรายการในถังขยะ");
      const snapshot = logRow.snapshot;
      const safe = safeSnapshot(snapshot);
      if (!safe || safe.id !== parcelId) throw createHttpError(409, "ข้อมูลสำรองแปลงไม่สมบูรณ์");
      const existingId = await client.query("SELECT id FROM app.parcels WHERE id = $1 FOR UPDATE", [parcelId]);
      if (existingId.rows[0]) throw createHttpError(409, "แปลงนี้ถูกกู้คืนแล้ว");
      const codeCollision = await client.query(`
        SELECT id FROM app.parcels WHERE parcel_code = $1 AND id <> $2 LIMIT 1 FOR UPDATE;
      `, [snapshot.parcel_code, parcelId]);
      if (codeCollision.rows[0]) throw createHttpError(409, "รหัสแปลงนี้ถูกใช้งานแล้ว ไม่สามารถกู้คืนได้");
      const owner = await client.query("SELECT id FROM app.users WHERE id = $1 LIMIT 1 FOR UPDATE", [snapshot.owner_user_id]);
      if (!owner.rows[0]) throw createHttpError(409, "ไม่พบเจ้าของแปลงเดิม");
      try {
        await parcelService._private.assertAutomaticStyleNameAvailable(
          client, snapshot.owner_user_id, snapshot.parcel_name,
        );
      } catch (error) {
        if (error?.statusCode === 409 && error.message === "ชื่อแปลงนี้ถูกใช้แล้ว กรุณาใช้ชื่ออื่น") {
          throw createHttpError(409, "มีแปลงชื่อนี้อยู่แล้ว กรุณาเปลี่ยนชื่อแปลงที่ใช้ชื่อนี้ก่อน");
        }
        throw error;
      }
      const jobResult = await client.query(`
        SELECT id, status, hold_until, archive_purged
        FROM app.cleanup_jobs
        WHERE parcel_id = $1 AND job_type = 'parcel_deletion'
        ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
      `, [parcelId]);
      const job = jobResult.rows[0];
      const holdTime = Date.parse(job?.hold_until);
      const now = Date.now();
      const withPhotos = job?.status === "pending" && job.archive_purged === false &&
        Number.isFinite(holdTime) && holdTime > now;
      const dataOnly = job?.status === "completed" && job.archive_purged === true;
      if (!withPhotos && !dataOnly) throw createHttpError(409, "กำลังลบถาวร ลองใหม่ภายหลัง");

      await client.query(`
        INSERT INTO app.parcels (id, owner_user_id, parcel_code, parcel_name, crop_type,
          rice_variety, planting_date, note, water_sources, water_source_other, recorder_role,
          landowner_first_name, landowner_last_name, geom, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8, $9::text[], $10, $11, $12, $13,
          ST_GeomFromEWKT($14)::geometry(MultiPolygon, 32647), $15, $16);
      `, valuesToInsert(snapshot));
      if (withPhotos) {
        const cancelled = await client.query(`
          UPDATE app.cleanup_jobs SET status = 'cancelled', locked_at = NULL, locked_by = NULL,
            last_error = NULL
          WHERE id = $1 AND status = 'pending' AND hold_until > now()
          RETURNING id;
        `, [job.id]);
        if (!cancelled.rows[0]) throw createHttpError(409, "กำลังลบถาวร ลองใหม่ภายหลัง");
      }
      await activityLog.recordActivity(client, {
        actorUserId: adminUserId, actorKind: "admin", action: "parcel.restore",
        parcel: { id: safe.id, parcelCode: safe.parcelCode, parcelName: safe.parcelName, ownerUserId: snapshot.owner_user_id },
      });
      await client.query("COMMIT");
      restoredParcel = { id: safe.id, parcelCode: safe.parcelCode, ownerUserId: snapshot.owner_user_id };
    } catch (error) {
      await client.query("ROLLBACK");
      if (error?.code === "23505" && error.constraint === "parcels_parcel_code_key") {
        throw createHttpError(409, "รหัสแปลงนี้ถูกใช้งานแล้ว ไม่สามารถกู้คืนได้");
      }
      throw error;
    }

    if (google?.enabled) {
      try {
        if (typeof google.restoreArchivedParcelRow === "function") await google.restoreArchivedParcelRow(restoredParcel.parcelCode);
        await (dependencies.mirrorUser || parcelMirrorService.mirrorUser)(restoredParcel.ownerUserId, google, client);
        await (dependencies.mirrorParcel || parcelMirrorService.mirrorParcel)(restoredParcel.id, google, client);
      } catch {
        sheetPending = true;
      }
    } else {
      sheetPending = true;
    }
  });
  return { restored: true, sheetPending };
}

async function resyncParcelSheet(database = db, logId, google, dependencies = {}) {
  const logRow = await findDeleteLog(database, logId);
  const parcelId = parcelService._private.validateUuid(logRow.parcel_id);
  const result = await database.query(`
    SELECT p.id, p.owner_user_id, p.parcel_code
    FROM app.parcels AS p WHERE p.id = $1 LIMIT 1;
  `, [parcelId]);
  const parcel = result.rows[0];
  if (!parcel) throw createHttpError(404, "ไม่พบแปลงที่กู้คืน");
  if (!google?.enabled) return { sheetPending: true };
  try {
    if (typeof google.restoreArchivedParcelRow === "function") await google.restoreArchivedParcelRow(parcel.parcel_code);
    await (dependencies.mirrorUser || parcelMirrorService.mirrorUser)(parcel.owner_user_id, google, database);
    await (dependencies.mirrorParcel || parcelMirrorService.mirrorParcel)(parcel.id, google, database);
    return { sheetPending: false };
  } catch {
    return { sheetPending: true };
  }
}

async function findPhoto(photoKeyValue, google) {
  if (typeof photoKeyValue !== "string" || !/^[a-f0-9]{32}$/.test(photoKeyValue)) throw createHttpError(404, "ไม่พบรูปในถังขยะ");
  if (!google?.enabled || typeof google.listDeletedPhotos !== "function") throw createHttpError(503, "บริการถังขยะยังไม่พร้อมใช้งาน");
  const rows = await google.listDeletedPhotos();
  const matches = rows.filter((row) => photoKey(row.parcelCode, row.linkImage) === photoKeyValue);
  if (matches.length !== 1 || !/^[A-Za-z0-9_-]+$/.test(matches[0]?.fileId || "")) throw createHttpError(404, "ไม่พบรูปในถังขยะ");
  return matches[0];
}

async function getTrashPhotoImage(photoKeyValue, google) {
  const row = await findPhoto(photoKeyValue, google);
  return google.getImage(row.fileId);
}

async function restorePhoto(database = db, photoKeyValue, adminUserId, google, dependencies = {}) {
  if (typeof adminUserId !== "string" || !UUID.test(adminUserId)) throw createHttpError(400, "ข้อมูลผู้ดูแลไม่ถูกต้อง");
  const photo = await findPhoto(photoKeyValue, google);
  const parcelResult = await database.query(`
    SELECT id, owner_user_id, parcel_code FROM app.parcels
    WHERE parcel_code = $1 LIMIT 1;
  `, [photo.parcelCode]);
  const parcel = parcelResult.rows[0];
  if (!parcel) throw createHttpError(404, "ไม่พบแปลง");
  const withLock = dependencies.withMutationLock || parcelService.withParcelMutationLock;
  let sheetPending = false;
  await withLock(parcel.id, async (client) => {
    await (dependencies.assertNoSavedEdit || parcelEditService.assertNoSavedEdit)(parcel.id, client);
    const currentImages = await google.getParcelImages(parcel.parcel_code, parcel.owner_user_id);
    const imageAlreadyPresent = currentImages.some((image) =>
      image.linkImage === photo.linkImage || image.fileId === photo.fileId);
    if (currentImages.length >= 5 && !imageAlreadyPresent) throw createHttpError(409, "แปลงนี้มีรูปครบ 5 รูปแล้ว");

    await client.query("BEGIN");
    try {
      const jobResult = await client.query(`
        SELECT id, status, hold_until, archive_purged, remaining_file_ids, archived_file_ids
        FROM app.cleanup_jobs WHERE parcel_code = $1 AND job_type = 'photo_deletion'
          AND $2::text = ANY(archived_file_ids)
        ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
      `, [photo.parcelCode, photo.fileId]);
      const job = jobResult.rows[0];
      if (job) {
        const holdTime = Date.parse(job.hold_until);
        if (job.status !== "pending" || job.archive_purged || !Number.isFinite(holdTime) || holdTime <= Date.now()) {
          throw createHttpError(409, "กำลังลบถาวร ลองใหม่ภายหลัง");
        }
        if (!(job.remaining_file_ids || []).includes(photo.fileId)) {
          throw createHttpError(409, "กำลังลบถาวร ลองใหม่ภายหลัง");
        }
        const updatedJob = await client.query(`
          UPDATE app.cleanup_jobs
          SET remaining_file_ids = array_remove(remaining_file_ids, $2::text),
            archived_file_ids = array_remove(archived_file_ids, $2::text),
            archive_purged = cardinality(array_remove(archived_file_ids, $2::text)) = 0,
            status = CASE WHEN cardinality(array_remove(remaining_file_ids, $2::text)) = 0
              THEN 'completed' ELSE 'pending' END,
            completed_at = CASE WHEN cardinality(array_remove(remaining_file_ids, $2::text)) = 0
              THEN now() ELSE NULL END,
            locked_at = NULL, locked_by = NULL, last_error = NULL
          WHERE id = $1 AND status = 'pending'
            AND $2::text = ANY(remaining_file_ids) AND $2::text = ANY(archived_file_ids)
          RETURNING id;
        `, [job.id, photo.fileId]);
        if (!updatedJob.rows[0]) throw createHttpError(409, "กำลังลบถาวร ลองใหม่ภายหลัง");
        await activityLog.recordActivityBestEffort(client, {
          actorUserId: adminUserId, actorKind: "admin", action: "photo.restore",
          parcel: { id: parcel.id, parcelCode: parcel.parcel_code }, photoCount: 1,
        });
      }
      // No matching archived_file_ids entry means a prior committed restore released this file.
      // Keep retries on the idempotent Sheet path without applying the database update again.
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
    try {
      await google.restoreDeletedPhoto(parcel.parcel_code, parcel.owner_user_id, photo.linkImage);
    } catch {
      sheetPending = true;
    }
  });
  return { restored: true, sheetPending };
}

module.exports = {
  listTrash,
  restoreParcel,
  resyncParcelSheet,
  restorePhoto,
  getTrashPhotoImage,
  _private: { photoKey, safeSnapshot, remainingDays, valuesToInsert, findDeleteLog, findPhoto },
};
