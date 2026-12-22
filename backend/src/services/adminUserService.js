const db = require("../config/database");
const { validateRealName } = require("./appUserService");
const { _private: { normalizeOwnerContact } } = require("./adminParcelService");
const { mirrorUser } = require("./parcelMirrorService");
const { recordActivity } = require("./activityLogService");
const { logGoogleFailure } = require("../utils/googleError");
const createHttpError = require("../utils/httpError");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FIELDS = Object.freeze({
  firstName: "first_name", lastName: "last_name", moo: "address_moo",
  village: "address_village", subdistrict: "address_subdistrict",
  district: "address_district", phone: "phone",
});
const USER_COLUMNS = `u.id, u.display_name, u.first_name, u.last_name, u.phone,
  u.address_moo, u.address_village, u.address_subdistrict, u.address_district, u.created_at,
  u.created_at::text AS cursor_created_at,
  (SELECT count(*) FROM app.parcels AS p WHERE p.owner_user_id = u.id) AS parcel_count`;

function validateId(id) {
  if (typeof id !== "string" || !UUID.test(id)) throw createHttpError(400, "รหัสผู้ใช้ไม่ถูกต้อง");
  return id;
}

function mapUser(row, detail = false) {
  return {
    id: row.id, displayName: row.display_name || "", firstName: row.first_name || "",
    lastName: row.last_name || "", phone: row.phone ?? null,
    subdistrict: row.address_subdistrict ?? null, district: row.address_district ?? null,
    parcelCount: Number(row.parcel_count || 0), createdAt: row.created_at,
    ...(detail ? { moo: row.address_moo == null ? null : Number(row.address_moo),
      village: row.address_village ?? null } : {}),
  };
}

function parseCursor(cursor) {
  if (!cursor) return null;
  try {
    const decoded = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (!UUID.test(decoded.id) || typeof decoded.createdAt !== "string" ||
      !Number.isFinite(Date.parse(decoded.createdAt))) throw new Error("invalid");
    return decoded;
  } catch {
    throw createHttpError(400, "ตำแหน่งหน้ารายการไม่ถูกต้อง");
  }
}

async function listUsers(database = db, { q, cursor, limit } = {}) {
  const size = Number(limit ?? 50);
  const pageSize = Number.isInteger(size) && size > 0 ? Math.min(size, 50) : 50;
  const search = typeof q === "string" ? q.trim().slice(0, 120) : "";
  const position = parseCursor(cursor);
  const params = [];
  const conditions = [];
  if (search) {
    params.push(`%${search}%`);
    const p = `$${params.length}`;
    conditions.push(`(u.first_name ILIKE ${p} OR u.last_name ILIKE ${p}
      OR u.display_name ILIKE ${p} OR u.phone ILIKE ${p})`);
  }
  if (position) {
    params.push(position.createdAt, position.id);
    conditions.push(`(u.created_at, u.id) < ($${params.length - 1}::timestamptz, $${params.length}::uuid)`);
  }
  params.push(pageSize + 1);
  const result = await database.query(`
    SELECT ${USER_COLUMNS} FROM app.users AS u
    ${conditions.length ? "WHERE " + conditions.join(" AND ") : ""}
    ORDER BY u.created_at DESC, u.id DESC LIMIT $${params.length};
  `, params);
  const rows = result.rows.slice(0, pageSize);
  const last = rows[rows.length - 1];
  const nextCursor = result.rows.length > pageSize && last
    ? Buffer.from(JSON.stringify({ createdAt: last.cursor_created_at || new Date(last.created_at).toISOString(),
      id: last.id })).toString("base64url") : null;
  return { users: rows.map(row => mapUser(row)), nextCursor };
}

async function getUser(database = db, id) {
  validateId(id);
  const result = await database.query(`
    SELECT ${USER_COLUMNS} FROM app.users AS u WHERE u.id = $1;
  `, [id]);
  if (!result.rows[0]) throw createHttpError(404, "ไม่พบผู้ใช้งาน");
  const parcels = await database.query(`
    SELECT id, parcel_code, parcel_name, crop_type, created_at
    FROM app.parcels WHERE owner_user_id = $1 ORDER BY created_at DESC, id DESC;
  `, [id]);
  return { user: mapUser(result.rows[0], true), parcels: parcels.rows.map(row => ({
    id: row.id, parcelCode: row.parcel_code, parcelName: row.parcel_name,
    cropType: row.crop_type, createdAt: row.created_at,
  })) };
}

function normalizeUpdate(body) {
  if (!body || typeof body !== "object" || Array.isArray(body) ||
    Object.keys(body).some(key => !Object.hasOwn(FIELDS, key))) {
    throw createHttpError(400, "ข้อมูลผู้ใช้ไม่ถูกต้อง");
  }
  const values = {};
  if (Object.hasOwn(body, "firstName")) values.firstName = validateRealName(body.firstName);
  if (Object.hasOwn(body, "lastName")) values.lastName = validateRealName(body.lastName);
  const contact = Object.fromEntries(Object.entries(body).filter(([key]) => key !== "firstName" && key !== "lastName"));
  return { ...values, ...normalizeOwnerContact(contact) };
}

async function updateUser(database = db, adminUserId, id, body, google) {
  validateId(id);
  validateId(adminUserId);
  const values = normalizeUpdate(body);
  let client = database;
  let release = false;
  if (typeof database.connect === "function") {
    client = await database.connect();
    release = true;
  } else if (typeof database.pool?.connect === "function") {
    client = await database.pool.connect();
    release = true;
  }
  let user;
  let changed = false;
  try {
    await client.query("BEGIN");
    try {
      const current = await client.query(`
        SELECT ${USER_COLUMNS} FROM app.users AS u WHERE u.id = $1 FOR UPDATE OF u;
      `, [id]);
      const row = current.rows[0];
      if (!row) throw createHttpError(404, "ไม่พบผู้ใช้งาน");
      if (Object.hasOwn(values, "firstName") || Object.hasOwn(values, "lastName")) {
        if (!(values.firstName ?? row.first_name) || !(values.lastName ?? row.last_name)) {
          throw createHttpError(400, "กรุณากรอกชื่อและนามสกุลให้ครบ");
        }
      }
      const changes = {};
      const keys = Object.keys(values).filter(key => (row[FIELDS[key]] ?? null) !== values[key]);
      for (const key of keys) changes[FIELDS[key]] = { from: row[FIELDS[key]] ?? null, to: values[key] };
      if (keys.length) {
        const params = [id];
        const assignments = keys.map(key => {
          params.push(values[key]);
          return `${FIELDS[key]} = $${params.length}`;
        });
        const updated = await client.query(`
          UPDATE app.users SET ${assignments.join(", ")}, updated_at = now() WHERE id = $1
          RETURNING id, display_name, first_name, last_name, phone, address_moo,
            address_village, address_subdistrict, address_district, created_at;
        `, params);
        await recordActivity(client, { actorUserId: adminUserId, actorKind: "admin",
          action: "user.update", targetUserId: id, changes });
        user = mapUser({ ...updated.rows[0], parcel_count: row.parcel_count }, true);
        changed = true;
      } else {
        user = mapUser(row, true);
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  } finally {
    if (release) client.release();
  }
  let sheetSyncFailed = false;
  if (changed && google?.enabled) {
    try {
      await mirrorUser(id, google, database);
    } catch (error) {
      sheetSyncFailed = true;
      logGoogleFailure("google-mirror-sync-failed", error, { entity: "user", operation: "update" });
    }
  }
  return { user, sheetSyncFailed };
}

module.exports = { listUsers, getUser, updateUser };
