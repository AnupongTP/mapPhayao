// Questions, answers and daily counts of the "ถาม" tab.
// Every statement that starts from a user is limited to that user's own rows.
const createHttpError = require("../utils/httpError");

const DAY = "(now() AT TIME ZONE 'Asia/Bangkok')::date";
const FIELDS = `id, client_message_id, parcel_id, question, image_count, status, answer, basis, sources,
  error_code, attempts, rating, created_at, queued_at, answered_at`;
const THREAD = "owner_user_id = $1 AND parcel_id IS NOT DISTINCT FROM $2::uuid";

function askError(statusCode, code, message) {
  return Object.assign(createHttpError(statusCode, message), { code });
}

const activeError = () => askError(409, "ASK_ACTIVE", "รอคำตอบของคำถามก่อนหน้าก่อน");
const quotaError = () => askError(429, "ASK_USER_QUOTA", "วันนี้ถามครบแล้ว พรุ่งนี้ถามใหม่ได้");

function mapMessage(row) {
  return {
    id: row.id, clientMessageId: row.client_message_id, parcelId: row.parcel_id, question: row.question,
    imageCount: row.image_count, status: row.status, answer: row.answer, basis: row.basis, sources: row.sources,
    errorCode: row.error_code, attempts: row.attempts, rating: row.rating, photos: row.photos || [], createdAt: row.created_at, queuedAt: row.queued_at, answeredAt: row.answered_at,
  };
}

function createAskStore(database) {
  async function transaction(work) {
    const client = await database.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await work(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      if (error?.code === "23505" && error.constraint === "ask_messages_one_active_idx") {
        throw activeError();
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async function useQuota(client, userId, { perUser, total }) {
    const everyone = await client.query(`SELECT COALESCE(sum(count), 0)::int AS count FROM app.ask_daily_usage WHERE usage_day = ${DAY}`);
    if (everyone.rows[0].count >= total) throw askError(429, "ASK_TOTAL_QUOTA", "ระบบหยุดรับคำถามชั่วคราว");
    const mine = await client.query(`INSERT INTO app.ask_daily_usage AS u (user_id, usage_day, count)
      SELECT $1, ${DAY}, 1 WHERE $2::int > 0
      ON CONFLICT (user_id, usage_day) DO UPDATE SET count = u.count + 1 WHERE u.count < $2::int
      RETURNING usage_day`, [userId, perUser]);
    if (!mine.rows[0]) throw quotaError();
  }

  async function findByClientId(client, userId, clientMessageId) {
    const { rows } = await client.query(`SELECT ${FIELDS} FROM app.ask_messages
      WHERE owner_user_id = $1 AND client_message_id = $2`, [userId, clientMessageId]);
    return rows[0] ? mapMessage(rows[0]) : null;
  }

  // A cheap look before photos are decoded. createQuestion and retryQuestion still decide.
  async function precheck({ userId, clientMessageId, perUser }) {
    const { rows } = await database.query(`SELECT client_message_id = $2::uuid AS same FROM app.ask_messages
      WHERE owner_user_id = $1 AND (status IN ('queued','running') OR client_message_id = $2::uuid)`, [userId, clientMessageId]);
    if (rows.some((row) => row.same)) return;
    if (rows.length) throw activeError();
    if (await remaining(userId, perUser) === 0) throw quotaError();
  }

  async function createQuestion({ userId, parcelId, clientMessageId, question, imageCount, perUser, total }) {
    return transaction(async (client) => {
      const { rows } = await client.query(`INSERT INTO app.ask_messages
          (owner_user_id, parcel_id, client_message_id, question, image_count, status, usage_day)
        VALUES ($1, $2, $3, $4, $5, 'queued', ${DAY})
        ON CONFLICT (owner_user_id, client_message_id) DO NOTHING RETURNING ${FIELDS}`,
      [userId, parcelId, clientMessageId, question, imageCount]);
      if (!rows[0]) return { message: await findByClientId(client, userId, clientMessageId), created: false };
      await useQuota(client, userId, { perUser, total });
      return { message: mapMessage(rows[0]), created: true };
    });
  }

  async function retryQuestion({ userId, id, imageCount, perUser, total }) {
    return transaction(async (client) => {
      const { rows } = await client.query(`UPDATE app.ask_messages SET status = 'queued', attempts = attempts + 1,
          image_count = $3, error_code = NULL, queued_at = now(), started_at = NULL, usage_day = ${DAY}
        WHERE id = $1 AND owner_user_id = $2 AND status = 'failed' AND (image_count = 0 OR $3::int > 0) RETURNING ${FIELDS}`, [id, userId, imageCount]);
      if (!rows[0]) throw askError(404, "ASK_NOT_FOUND", "ไม่พบคำถามที่ลองใหม่ได้");
      await useQuota(client, userId, { perUser, total });
      return mapMessage(rows[0]);
    });
  }

  async function saveFixedAnswer({ userId, parcelId, clientMessageId, question, answer }) {
    const { rows } = await database.query(`INSERT INTO app.ask_messages
        (owner_user_id, parcel_id, client_message_id, question, status, answer, basis, answered_at)
      VALUES ($1, $2, $3, $4, 'answered', $5, 'none', now())
      ON CONFLICT (owner_user_id, client_message_id) DO NOTHING RETURNING ${FIELDS}`,
    [userId, parcelId, clientMessageId, question, answer]);
    return rows[0] ? mapMessage(rows[0]) : findByClientId(database, userId, clientMessageId);
  }

  async function markRunning(id, attempt) {
    const { rowCount } = await database.query(`UPDATE app.ask_messages SET status = 'running', started_at = now()
      WHERE id = $1 AND attempts = $2 AND status = 'queued'`, [id, attempt]);
    return rowCount === 1;
  }

  async function finish(id, attempt, { answer, basis, sources }) {
    const { rowCount } = await database.query(`UPDATE app.ask_messages SET status = 'answered', answer = $3, basis = $4,
        sources = $5::jsonb, error_code = NULL, answered_at = now()
      WHERE id = $1 AND attempts = $2 AND status = 'running'`, [id, attempt, answer, basis, JSON.stringify(sources)]);
    return rowCount === 1;
  }

  async function fail(id, attempt, errorCode, { refund }) {
    const { rows } = await database.query(`WITH failed AS (
        UPDATE app.ask_messages SET status = 'failed', error_code = $3
        WHERE id = $1 AND attempts = $2 AND status IN ('queued','running') RETURNING owner_user_id, usage_day
      ), refunded AS (
        UPDATE app.ask_daily_usage AS u SET count = u.count - 1 FROM failed AS f
        WHERE $4::boolean AND u.user_id = f.owner_user_id AND u.usage_day = f.usage_day AND u.count > 0
      ) SELECT 1 FROM failed`, [id, attempt, errorCode, refund]);
    return rows.length === 1;
  }

  // Work lives in memory, so a restart can leave rows behind.
  async function expireStale(userId) {
    const { rows } = await database.query(`SELECT id, attempts, status FROM app.ask_messages WHERE owner_user_id = $1
      AND ((status = 'queued' AND queued_at < now() - interval '2 minutes')
        OR (status = 'running' AND started_at < now() - interval '3 minutes'))`, [userId]);
    for (const row of rows) {
      const waiting = row.status === "queued";
      await fail(row.id, row.attempts, waiting ? "busy" : "timeout", { refund: waiting });
    }
  }

  async function purgeOld(userId) {
    await database.query(`DELETE FROM app.ask_messages WHERE owner_user_id = $1
      AND created_at < now() - interval '90 days'`, [userId]);
  }

  // Fixed sentences carry no farming advice, so there is nothing to rate.
  async function rate(userId, id, rating) {
    const { rowCount } = await database.query(`UPDATE app.ask_messages SET rating = $3
      WHERE id = $1 AND owner_user_id = $2 AND status = 'answered' AND basis <> 'none'`, [id, userId, rating]);
    if (!rowCount) throw askError(404, "ASK_NOT_FOUND", "ไม่พบคำตอบนี้แล้ว");
  }

  async function clearThread(userId, parcelId) {
    await database.query(`DELETE FROM app.ask_messages WHERE ${THREAD}`, [userId, parcelId]);
  }

  async function listThread(userId, parcelId) {
    const { rows } = await database.query(`SELECT ${FIELDS}, ARRAY(SELECT p.id FROM app.ask_photos AS p
        WHERE p.message_id = ask_messages.id AND p.file_id IS NOT NULL ORDER BY p.position) AS photos
      FROM app.ask_messages WHERE ${THREAD}
      ORDER BY created_at DESC, id DESC LIMIT 50`, [userId, parcelId]);
    return rows.reverse().map(mapMessage);
  }

  async function history(userId, parcelId, beforeId) {
    const { rows } = await database.query(`SELECT question, answer FROM app.ask_messages WHERE ${THREAD}
      AND status = 'answered' AND id <> $3
      AND created_at <= (SELECT created_at FROM app.ask_messages WHERE id = $3 AND owner_user_id = $1)
      ORDER BY created_at DESC, id DESC LIMIT 5`, [userId, parcelId, beforeId]);
    return rows.reverse();
  }

  async function remaining(userId, perUser) {
    const { rows } = await database.query(`SELECT count FROM app.ask_daily_usage
      WHERE user_id = $1 AND usage_day = ${DAY}`, [userId]);
    return Math.max(0, perUser - (rows[0]?.count || 0));
  }

  // The running season of a parcel: dates and kinds of work only, never the notes.
  async function planning(userId, parcelId) {
    const { rows: [cycle] } = await database.query(`SELECT id, crop_type, variety_name, planted_date_source,
        CASE WHEN status IN ('planted','harvested') THEN to_char(planted_date, 'YYYY-MM-DD') END AS planted_date
      FROM app.crop_cycles WHERE owner_user_id = $1 AND parcel_id = $2 AND status <> 'closed'`, [userId, parcelId]);
    if (!cycle) return { cycle: null, activities: [] };
    const { rows } = await database.query(`SELECT to_char(activity_date, 'YYYY-MM-DD') AS date, activity_type AS type
      FROM app.crop_activities WHERE cycle_id = $1 ORDER BY activity_date DESC, created_at DESC LIMIT 5`, [cycle.id]);
    return { cycle: { cropType: cycle.crop_type, varietyName: cycle.variety_name, plantedDate: cycle.planted_date,
      plantedDateSource: cycle.planted_date_source }, activities: rows };
  }

  // The row comes first, so a file can always be traced back and removed.
  async function reservePhoto(messageId, position) {
    const { rows } = await database.query(`INSERT INTO app.ask_photos (message_id, position)
      SELECT id, $2 FROM app.ask_messages WHERE id = $1 AND status = 'answered'
      ON CONFLICT (message_id, position) DO NOTHING RETURNING id`, [messageId, position]);
    return rows[0]?.id || null;
  }

  async function savePhoto(id, fileId) {
    const { rowCount } = await database.query("UPDATE app.ask_photos SET file_id = $2 WHERE id = $1 AND (file_id IS NULL OR file_id = $2)", [id, fileId]);
    return rowCount === 1;
  }

  async function removePhoto(id) {
    await database.query("DELETE FROM app.ask_photos WHERE id = $1", [id]);
  }

  async function findPhotoFile(userId, id) {
    const { rows } = await database.query(`SELECT p.file_id FROM app.ask_photos AS p
      JOIN app.ask_messages AS m ON m.id = p.message_id
      WHERE p.id = $1 AND m.owner_user_id = $2 AND p.file_id IS NOT NULL
        AND (m.parcel_id IS NULL OR EXISTS (SELECT 1 FROM app.parcels AS parcel
          WHERE parcel.id = m.parcel_id AND parcel.owner_user_id = m.owner_user_id))`, [id, userId]);
    return rows[0]?.file_id || null;
  }

  async function purgeExpired() {
    await database.query("DELETE FROM app.ask_messages WHERE created_at < now() - interval '90 days'");
  }

  // Photos nobody can open again: the message is gone, or its parcel is gone and can no longer be restored.
  // A row without a file may still be uploading, so it gets an hour. Retries slow down to one a day; after 60 the row stays for diagnosis.
  async function claimDeadPhotos(limit) {
    const { rows } = await database.query(`UPDATE app.ask_photos SET attempts = attempts + 1,
        next_attempt_at = now() + least(interval '1 day', interval '5 minutes' * power(2, least(attempts, 9)))
      WHERE id IN (SELECT p.id FROM app.ask_photos AS p LEFT JOIN app.ask_messages AS m ON m.id = p.message_id
        WHERE p.next_attempt_at <= now() AND p.attempts < 60
          AND (p.file_id IS NOT NULL OR p.created_at < now() - interval '1 hour')
          AND (m.id IS NULL OR (m.parcel_id IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM app.parcels AS parcel WHERE parcel.id = m.parcel_id)
            AND NOT EXISTS (SELECT 1 FROM app.cleanup_jobs AS job WHERE job.parcel_id = m.parcel_id AND job.hold_until > now())))
        ORDER BY p.next_attempt_at LIMIT $1 FOR UPDATE OF p SKIP LOCKED)
      RETURNING id, file_id`, [limit]);
    return rows.map((row) => ({ id: row.id, fileId: row.file_id }));
  }

  async function loadArticles() {
    const { rows } = await database.query("SELECT id, title, agency, source_url, text FROM app.ask_articles ORDER BY id");
    return rows;
  }

  return { precheck, createQuestion, retryQuestion, saveFixedAnswer, markRunning, finish, fail, expireStale, purgeOld,
    rate, clearThread, listThread, history, planning, remaining, loadArticles,
    reservePhoto, savePhoto, removePhoto, findPhotoFile, purgeExpired, claimDeadPhotos };
}

module.exports = { createAskStore, askError };
