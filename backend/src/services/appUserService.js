const db = require("../config/database");
const createHttpError = require("../utils/httpError");

function normalizeLineUserId(value) {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim();
}

function mapAppUserRow(row) {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
  };
}

async function findOrCreateLineUser(lineUserId, options = {}) {
  const normalizedLineUserId = normalizeLineUserId(lineUserId);
  if (!normalizedLineUserId) {
    throw createHttpError(400, "Verified LINE user is required");
  }

  const queryRunner = options.client || db;

  const inserted = await queryRunner.query(
    `
    INSERT INTO app.users (line_user_id)
    VALUES ($1)
    ON CONFLICT (line_user_id) DO NOTHING
    RETURNING id;
    `,
    [normalizedLineUserId],
  );

  const insertedUser = mapAppUserRow(inserted.rows[0]);
  if (insertedUser) {
    return insertedUser;
  }

  const existing = await queryRunner.query(
    `
    SELECT id
    FROM app.users
    WHERE line_user_id = $1
    LIMIT 1;
    `,
    [normalizedLineUserId],
  );

  const existingUser = mapAppUserRow(existing.rows[0]);
  if (!existingUser) {
    throw createHttpError(500, "Unable to resolve application user");
  }

  return existingUser;
}

async function updateVerifiedDisplayName(userId, displayName) {
  const name = typeof displayName === "string" ? displayName.trim().slice(0, 255) : "";
  if (!name) return;
  await db.query(`
    UPDATE app.users SET display_name = $2
    WHERE id = $1 AND display_name IS DISTINCT FROM $2;
  `, [userId, name]);
}

async function findExistingLocalDevUser(userId, options = {}) {
  if (typeof userId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
    return null;
  }
  const result = await (options.database || db).query(`
    SELECT id, line_user_id
    FROM app.users
    WHERE id = $1
    LIMIT 1;
  `, [userId]);
  const row = result.rows[0];
  const lineUserId = normalizeLineUserId(row?.line_user_id);
  const isInternalUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    .test(lineUserId);
  return row?.id && lineUserId.startsWith("U") && !isInternalUuid
    ? { id: row.id, lineUserId } : null;
}

function validateRealName(value) {
  if (typeof value !== "string" || !value.trim() || value.length > 120 || /[\x00-\x1f\x7f]/.test(value)) {
    throw createHttpError(400, "กรุณาระบุชื่อและนามสกุล อย่างละไม่เกิน 120 ตัวอักษร");
  }
  return value.trim().replace(/\s+/g, " ");
}

async function getProfile(userId, database = db) {
  const result = await database.query(`SELECT id, first_name, last_name FROM app.users WHERE id = $1`, [userId]);
  const row = result.rows[0];
  if (!row) throw createHttpError(404, "ไม่พบข้อมูลผู้ใช้งาน");
  return { userId: row.id, firstName: row.first_name || "", lastName: row.last_name || "", complete: Boolean(row.first_name && row.last_name) };
}

async function saveProfile(userId, payload) {
  const first = validateRealName(payload.firstName);
  const last = validateRealName(payload.lastName);
  await db.query(`UPDATE app.users SET first_name = $2, last_name = $3, updated_at = now() WHERE id = $1`, [userId, first, last]);
  return getProfile(userId);
}

async function resolveLandowner(userId, payload, database = db) {
  const profile = await getProfile(userId, database);
  if (!profile.complete) throw createHttpError(409, "กรุณากรอกข้อมูลผู้ใช้งานก่อนบันทึกแปลง");
  if (!["owner", "officer"].includes(payload.recorderRole)) throw createHttpError(400, "กรุณาเลือกฐานะผู้บันทึกข้อมูล");
  return payload.recorderRole === "owner"
    ? { recorderRole: "owner", landownerFirstName: profile.firstName, landownerLastName: profile.lastName }
    : { recorderRole: "officer", landownerFirstName: validateRealName(payload.landownerFirstName), landownerLastName: validateRealName(payload.landownerLastName) };
}

module.exports = {
  getProfile, saveProfile, resolveLandowner, validateRealName,
  findOrCreateLineUser,
  findExistingLocalDevUser,
  updateVerifiedDisplayName,
  _private: {
    normalizeLineUserId,
    mapAppUserRow,
  },
};
