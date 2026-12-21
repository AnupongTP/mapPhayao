const defaultDatabase = require("../config/database");
const createHttpError = require("../utils/httpError");
const { recordActivity } = require("./activityLogService");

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

module.exports = { getStatus, retryJob, _private: { jobStatus, withTransaction } };
