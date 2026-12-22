const defaultDatabase = require("../config/database");
const createHttpError = require("../utils/httpError");
const { recordActivity } = require("./activityLogService");
const { parseParcelImages } = require("./googleParcelIntegration");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getDatabase(database) {
  return database || defaultDatabase;
}

function jobStatus(row) {
  return row.status === "processing" ? "stuck" : "failed";
}

async function getStatus(database = defaultDatabase) {
  const source = getDatabase(database);
  const countsResult = await source.query(`
    SELECT
      COUNT(*) FILTER (WHERE status = 'pending' AND hold_until > now())::int AS held,
      COUNT(*) FILTER (WHERE status = 'pending' AND (hold_until IS NULL OR hold_until <= now()))::int AS due,
      COUNT(*) FILTER (WHERE status = 'failed')::int AS failed,
      COUNT(*) FILTER (WHERE status = 'processing' AND locked_at < now() - interval '600 seconds')::int AS stuck
    FROM app.cleanup_jobs;
  `);
  const count = countsResult.rows[0] || {};
  const jobsResult = await source.query(`
    SELECT id, parcel_code, job_type, status, attempts, last_error, updated_at,
      cardinality(remaining_file_ids)::int AS remaining_file_count
    FROM app.cleanup_jobs
    WHERE status = 'failed'
      OR (status = 'processing' AND locked_at < now() - interval '600 seconds')
    ORDER BY updated_at DESC, id DESC
    LIMIT 100;
  `);
  return {
    counts: {
      held: Number(count.held || 0),
      due: Number(count.due || 0),
      failed: Number(count.failed || 0),
      stuck: Number(count.stuck || 0),
    },
    jobs: jobsResult.rows.map((row) => ({
      id: row.id,
      parcelCode: row.parcel_code,
      jobType: row.job_type,
      status: jobStatus(row),
      attempts: Number(row.attempts || 0),
      lastError: row.last_error || null,
      updatedAt: row.updated_at,
      remainingFileCount: Number(row.remaining_file_count || 0),
    })),
  };
}

async function withTransaction(database, work) {
  const source = getDatabase(database);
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
      const result = await work(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    if (shouldRelease) client.release();
  }
}

async function retryJob(database = defaultDatabase, adminUserId, jobId) {
  if (typeof jobId !== "string" || !UUID.test(jobId)) {
    throw createHttpError(400, "งานในคิวไม่ถูกต้อง");
  }
  if (typeof adminUserId !== "string" || !UUID.test(adminUserId)) {
    throw createHttpError(400, "ข้อมูลผู้ดูแลไม่ถูกต้อง");
  }

  await withTransaction(database, async (client) => {
    const selected = await client.query(`
      SELECT id, parcel_id, parcel_code, status, attempts, last_error
      FROM app.cleanup_jobs
      WHERE id = $1
      FOR UPDATE;
    `, [jobId]);
    const job = selected.rows[0];
    if (!job) throw createHttpError(404, "ไม่พบงานในคิว");
    if (job.status !== "failed") throw createHttpError(409, "งานนี้ไม่ได้อยู่ในสถานะล้มเหลว");

    const updated = await client.query(`
      UPDATE app.cleanup_jobs
      SET status = 'pending', attempts = 0, next_attempt_at = now(),
        last_error = NULL, locked_at = NULL, locked_by = NULL
      WHERE id = $1 AND status = 'failed'
      RETURNING id;
    `, [jobId]);
    if (!updated.rows[0]) throw createHttpError(409, "งานนี้ไม่ได้อยู่ในสถานะล้มเหลว");

    await recordActivity(client, {
      actorUserId: adminUserId,
      actorKind: "admin",
      action: "job.retry",
      parcel: { id: job.parcel_id || null, parcelCode: job.parcel_code },
      changes: {
        last_error: { from: job.last_error, to: null },
        attempts: { from: Number(job.attempts || 0), to: 0 },
      },
    });
  });
  return { retried: true };
}

const FILE_ID = /^[A-Za-z0-9_-]+$/;
const CONTROL_PHOTO_LIMIT = 3;

function isMissingPhotoError(error) {
  return (error?.googleStage === "apps-script-read" && error?.bridgeCategory === "rejected") ||
    ["drive-file-not-found", "drive-file-invalid"].includes(error?.driveReadCategory);
}

async function readPhotoState(google, fileId) {
  if (typeof fileId !== "string" || !FILE_ID.test(fileId)) return "unknown";
  try {
    const stream = await google.getImage(fileId);
    stream?.on?.("error", () => {});
    stream?.destroy?.();
    return "present";
  } catch (error) {
    return isMissingPhotoError(error) ? "missing" : "unknown";
  }
}

// The bridge answers a missing file and a broken Drive connection the same way, so "missing"
// counts only when a photo that is still in use can be read right after.
async function canReadKnownPhoto(google, excludedIds) {
  let rows;
  try { rows = await google.readDashboardRows(); } catch { return false; }
  let tried = 0;
  for (const row of rows.reverse()) {
    let images;
    try { images = parseParcelImages(row); } catch { continue; }
    const image = images.find(({ fileId }) => !excludedIds.includes(fileId));
    if (!image) continue;
    if (await readPhotoState(google, image.fileId) === "present") return true;
    tried += 1;
    if (tried >= CONTROL_PHOTO_LIMIT) return false;
  }
  return false;
}

function assertClosable(job) {
  if (!job) throw createHttpError(404, "ไม่พบงานในคิว");
  if (job.status !== "failed") throw createHttpError(409, "งานนี้ไม่ได้อยู่ในสถานะล้มเหลว");
  if (!job.remaining_file_ids?.length) throw createHttpError(409, "งานนี้ไม่มีรูปค้าง กรุณากดลองใหม่");
}

async function inspectJobPhotos(database, google, jobId) {
  if (typeof jobId !== "string" || !UUID.test(jobId)) throw createHttpError(400, "งานในคิวไม่ถูกต้อง");
  const selected = await getDatabase(database).query(`
    SELECT id, status, remaining_file_ids FROM app.cleanup_jobs WHERE id = $1;
  `, [jobId]);
  const job = selected.rows[0];
  assertClosable(job);
  if (!google?.enabled) throw createHttpError(503, "ระบบเก็บรูปยังไม่พร้อมใช้งาน");
  const fileIds = job.remaining_file_ids;
  let states = [];
  for (const fileId of fileIds) states.push(await readPhotoState(google, fileId));
  if (states.includes("missing") && !await canReadKnownPhoto(google, fileIds)) {
    states = states.map((state) => state === "missing" ? "unknown" : state);
  }
  return { fileIds, states, canClose: states.every((state) => state === "missing") };
}

async function checkJobPhotos(database = defaultDatabase, google, jobId) {
  const { states, canClose } = await inspectJobPhotos(database, google, jobId);
  return { files: states.map((result, index) => ({ number: index + 1, result })), canClose };
}

async function closeJob(database = defaultDatabase, google, adminUserId, jobId) {
  if (typeof adminUserId !== "string" || !UUID.test(adminUserId)) {
    throw createHttpError(400, "ข้อมูลผู้ดูแลไม่ถูกต้อง");
  }
  const { fileIds, canClose } = await inspectJobPhotos(database, google, jobId);
  if (!canClose) throw createHttpError(409, "ยังยืนยันไม่ได้ว่ารูปหายไปแล้ว กรุณาตรวจรูปอีกครั้ง");

  await withTransaction(database, async (client) => {
    const selected = await client.query(`
      SELECT id, parcel_id, parcel_code, status, attempts, last_error, remaining_file_ids
      FROM app.cleanup_jobs
      WHERE id = $1
      FOR UPDATE;
    `, [jobId]);
    const job = selected.rows[0];
    assertClosable(job);
    if (job.remaining_file_ids.length !== fileIds.length ||
      job.remaining_file_ids.some((fileId, index) => fileId !== fileIds[index])) {
      throw createHttpError(409, "งานนี้เปลี่ยนไปแล้ว กรุณาตรวจรูปอีกครั้ง");
    }
    // Back to the queue without files: the worker still clears the Sheet archive rows and completes it.
    await client.query(`
      UPDATE app.cleanup_jobs
      SET remaining_file_ids = '{}', status = 'pending', attempts = 0, next_attempt_at = now(),
        last_error = NULL, locked_at = NULL, locked_by = NULL
      WHERE id = $1 AND status = 'failed';
    `, [jobId]);
    await recordActivity(client, {
      actorUserId: adminUserId,
      actorKind: "admin",
      action: "job.close",
      parcel: { id: job.parcel_id || null, parcelCode: job.parcel_code },
      changes: {
        last_error: { from: job.last_error, to: null },
        remaining_files: { from: fileIds.length, to: 0 },
      },
    });
  });
  return { closed: true };
}

module.exports = { getStatus, retryJob, checkJobPhotos, closeJob, _private: { jobStatus, withTransaction } };
