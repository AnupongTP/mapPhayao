const crypto = require("node:crypto");
const databaseDefault = require("../config/database");
const createHttpError = require("../utils/httpError");
const { recordActivity } = require("./activityLogService");

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_CLAIM_ATTEMPTS = 5;
const MAX_PENDING_INVITES = 5;
const CODE_TTL_HOURS = 24;
const ADMIN_LOCK_KEY = "farmtech-admin-membership";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function generateCode(randomBytes = crypto.randomBytes) {
  const raw = randomBytes(12);
  const chars = [...raw].map((byte) => CODE_ALPHABET[byte & 31]).join("");
  return `SA-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

function normalizeCode(value) {
  return typeof value === "string" ? value.trim().toUpperCase().replace(/[\s-]+/g, "") : "";
}

function hashCode(value) {
  return crypto.createHash("sha256").update(normalizeCode(value), "utf8").digest("hex");
}

function validUserId(value) {
  if (typeof value !== "string" || !UUID.test(value)) {
    throw createHttpError(400, "ข้อมูลผู้ดูแลไม่ถูกต้อง");
  }
  return value;
}

function getDatabase(database) {
  return database || databaseDefault;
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

async function lockAdminMembership(client) {
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1::text, 0))", [ADMIN_LOCK_KEY]);
}

async function findExistingLineUser(database, lineUserId) {
  const lineSubject = typeof lineUserId === "string" ? lineUserId.trim() : "";
  if (!lineSubject) return null;
  const result = await getDatabase(database).query(`
    SELECT id, display_name, first_name, last_name
    FROM app.users
    WHERE line_user_id = $1
    LIMIT 1;
  `, [lineSubject]);
  const row = result.rows[0];
  return row ? {
    id: row.id,
    displayName: row.display_name || "",
    firstName: row.first_name || "",
    lastName: row.last_name || "",
  } : null;
}

async function findOrCreateClaimUser(database, lineUserId) {
  const appUserService = require("./appUserService");
  return appUserService.findOrCreateLineUser(lineUserId, { client: getDatabase(database) });
}

async function issueBootstrapCode(database = databaseDefault) {
  const code = generateCode();
  await getDatabase(database).query(`
    INSERT INTO app.admin_codes (code_hash, kind, created_by, expires_at)
    VALUES ($1, 'bootstrap', NULL, now() + ($2::int * interval '1 hour'));
  `, [hashCode(code), CODE_TTL_HOURS]);
  return code;
}

async function claimCode(database, userId, code) {
  const db = getDatabase(database);
  const actorUserId = validUserId(userId);
  const attempt = await db.query(`
    INSERT INTO app.admin_claim_attempts (user_id, window_start, attempts)
    VALUES ($1, to_timestamp(floor(extract(epoch FROM now()) / 900) * 900), 1)
    ON CONFLICT (user_id, window_start)
    DO UPDATE SET attempts = app.admin_claim_attempts.attempts + 1
    RETURNING attempts;
  `, [actorUserId]);
  if (Number(attempt.rows[0]?.attempts || 0) > MAX_CLAIM_ATTEMPTS) {
    throw createHttpError(429, "ลองรหัสบ่อยเกินไป กรุณารอ 15 นาทีแล้วลองใหม่");
  }

  const codeHash = hashCode(code);
  return withTransaction(db, async (client) => {
    await lockAdminMembership(client);
    const existingAdmin = await client.query(`
      SELECT user_id FROM app.admins WHERE user_id = $1 FOR UPDATE;
    `, [actorUserId]);
    if (existingAdmin.rows[0]) throw createHttpError(409, "บัญชีนี้เป็นผู้ดูแลระบบอยู่แล้ว");

    const claimed = await client.query(`
      UPDATE app.admin_codes
      SET used_at = now(), used_by = $2
      WHERE code_hash = $1
        AND used_at IS NULL
        AND revoked_at IS NULL
        AND expires_at > now()
        AND (kind <> 'bootstrap' OR NOT EXISTS (
          SELECT 1 FROM app.admins WHERE is_owner = true
        ))
      RETURNING kind, created_by;
    `, [codeHash, actorUserId]);
    const row = claimed.rows[0];
    if (!row) throw createHttpError(400, "รหัสไม่ถูกต้องหรือหมดอายุ");

    const isOwner = row.kind === "bootstrap";
    await client.query(`
      INSERT INTO app.admins (user_id, is_owner, added_by)
      VALUES ($1, $2, $3);
    `, [actorUserId, isOwner, isOwner ? null : row.created_by || null]);
    await recordActivity(client, {
      actorUserId,
      actorKind: "admin",
      action: "admin.claim",
    });
    return { kind: row.kind };
  });
}

function publicInviteExpiry(value) {
  return value === Infinity || value === "infinity" ? null : value ?? null;
}

async function createInvite(database, actorUserId, expiresInDays = 7) {
  const actor = validUserId(actorUserId);
  if (![1, 7, 15, 30, null].includes(expiresInDays)) {
    throw createHttpError(400, "ระยะเวลาคำเชิญไม่ถูกต้อง");
  }
  return withTransaction(getDatabase(database), async (client) => {
    await lockAdminMembership(client);
    const pending = await client.query(`
      SELECT count(*)::int AS count
      FROM app.admin_codes
      WHERE kind = 'invite' AND used_at IS NULL AND revoked_at IS NULL AND expires_at > now();
    `);
    if (Number(pending.rows[0]?.count || 0) >= MAX_PENDING_INVITES) {
      throw createHttpError(409, "มีคำเชิญที่ยังใช้งานได้ครบ 5 รายการแล้ว");
    }
    const code = generateCode();
    const inserted = await client.query(`
      INSERT INTO app.admin_codes (code_hash, kind, created_by, expires_at)
      VALUES ($1, 'invite', $2, CASE WHEN $3::int IS NULL THEN 'infinity'::timestamptz
        ELSE now() + ($3::int * interval '1 day') END)
      RETURNING expires_at;
    `, [hashCode(code), actor, expiresInDays]);
    await recordActivity(client, { actorUserId: actor, actorKind: "admin", action: "admin.invite_create" });
    return { code, expiresAt: publicInviteExpiry(inserted.rows[0]?.expires_at) };
  });
}

async function revokeInvite(database, actorUserId, codeHash) {
  const actor = validUserId(actorUserId);
  const hash = typeof codeHash === "string" ? codeHash.toLowerCase() : "";
  if (!/^[a-f0-9]{64}$/.test(hash)) throw createHttpError(400, "รหัสคำเชิญไม่ถูกต้อง");
  return withTransaction(getDatabase(database), async (client) => {
    const revoked = await client.query(`
      UPDATE app.admin_codes
      SET revoked_at = now()
      WHERE code_hash = $1 AND kind = 'invite'
        AND used_at IS NULL AND revoked_at IS NULL AND expires_at > now()
      RETURNING code_hash;
    `, [hash]);
    if (!revoked.rows[0]) throw createHttpError(404, "ไม่พบคำเชิญที่ยังใช้งานได้");
    await recordActivity(client, { actorUserId: actor, actorKind: "admin", action: "admin.invite_revoke" });
    return { revoked: true };
  });
}

async function listAdmins(database = databaseDefault) {
  const result = await getDatabase(database).query(`
    SELECT admin.user_id, admin.is_owner, admin.added_by, admin.created_at,
      app_user.display_name, app_user.first_name, app_user.last_name
    FROM app.admins AS admin
    JOIN app.users AS app_user ON app_user.id = admin.user_id
    ORDER BY admin.is_owner DESC, app_user.last_name, app_user.first_name, admin.created_at;
  `);
  return result.rows.map((row) => ({
    userId: row.user_id,
    isOwner: Boolean(row.is_owner),
    addedBy: row.added_by || null,
    createdAt: row.created_at,
    displayName: row.display_name || "",
    firstName: row.first_name || "",
    lastName: row.last_name || "",
  }));
}

async function listPendingInvites(database = databaseDefault) {
  const result = await getDatabase(database).query(`
    SELECT code_hash, created_at, expires_at, created_by
    FROM app.admin_codes
    WHERE kind = 'invite' AND used_at IS NULL AND revoked_at IS NULL AND expires_at > now()
    ORDER BY created_at DESC;
  `);
  return result.rows.map((row) => ({
    codeHash: row.code_hash,
    createdAt: row.created_at,
    expiresAt: publicInviteExpiry(row.expires_at),
    createdBy: row.created_by || null,
  }));
}

async function removeAdmin(database, actorUserId, targetUserId) {
  const actor = validUserId(actorUserId);
  const target = validUserId(targetUserId);
  if (actor === target) throw createHttpError(409, "ไม่สามารถลบบัญชีผู้ดูแลที่กำลังใช้งานได้");
  return withTransaction(getDatabase(database), async (client) => {
    await lockAdminMembership(client);
    const selected = await client.query(`
      SELECT user_id, is_owner FROM app.admins WHERE user_id = $1 FOR UPDATE;
    `, [target]);
    const admin = selected.rows[0];
    if (!admin) throw createHttpError(404, "ไม่พบผู้ดูแลระบบ");
    if (admin.is_owner) throw createHttpError(409, "ไม่สามารถลบเจ้าของระบบได้");
    const count = await client.query("SELECT count(*)::int AS count FROM app.admins;");
    if (Number(count.rows[0]?.count || 0) <= 1) throw createHttpError(409, "ต้องเหลือผู้ดูแลระบบอย่างน้อย 1 คน");
    await client.query("DELETE FROM app.admins WHERE user_id = $1", [target]);
    await recordActivity(client, { actorUserId: actor, actorKind: "admin", action: "admin.remove", targetUserId: target });
    return { removed: true };
  });
}

async function getAdmin(database, userId) {
  const result = await getDatabase(database).query(`
    SELECT user_id, is_owner FROM app.admins WHERE user_id = $1 LIMIT 1;
  `, [validUserId(userId)]);
  const row = result.rows[0];
  return row ? { userId: row.user_id, isOwner: Boolean(row.is_owner) } : null;
}

module.exports = {
  CODE_ALPHABET,
  MAX_CLAIM_ATTEMPTS,
  MAX_PENDING_INVITES,
  CODE_TTL_HOURS,
  generateCode,
  normalizeCode,
  hashCode,
  issueBootstrapCode,
  claimCode,
  createInvite,
  revokeInvite,
  listAdmins,
  listPendingInvites,
  removeAdmin,
  findExistingLineUser,
  findOrCreateClaimUser,
  getAdmin,
  withTransaction,
};
