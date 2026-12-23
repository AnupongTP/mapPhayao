// Planting plans, field work and planning settings of the signed-in user.
// Every read and write is limited to parcels the user owns right now.
const db = require("../config/database");
const createHttpError = require("../utils/httpError");
const { _private: { normalizeOwnerContact } } = require("./adminParcelService");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_JSON_BYTES = 16 * 1024;
const MAX_COST = 9999999999;
const SAVE_STATUSES = new Set(["planning", "planned", "planted", "harvested"]);
const ACTIVITY_TYPES = new Set(["fertilizer", "spray", "water", "weed", "other"]);
const NEXT_STATUS = {
  planning: new Set(["planning", "planned", "planted"]),
  planned: new Set(["planned", "planning", "planted"]),
  planted: new Set(["planted", "planning", "harvested"]),
  harvested: new Set(["harvested"]),
};
const CYCLE_KEYS = new Set(["version", "status", "cropType", "varietyName", "calcVariety", "method",
  "planADate", "planBDate", "selectedPlan", "plantedDate", "plantedDateSource", "expectedHarvestDate",
  "estimate", "harvest", "water", "alerts"]);
const ACTIVITY_KEYS = new Set(["cycleId", "date", "type", "note", "costBaht"]);
const CONFLICT = "ข้อมูลนี้ถูกแก้จากเครื่องอื่นแล้ว";
const BAD_INPUT = "ข้อมูลแผนปลูกไม่ถูกต้อง";

const day = (column) => `to_char(${column}, 'YYYY-MM-DD')`;
const cycleFields = (alias = "c") => `${alias}.id, ${alias}.parcel_id, ${alias}.status, ${alias}.crop_type,
  ${alias}.variety_name, ${alias}.calc_variety, ${alias}.method, ${day(`${alias}.plan_a_date`)} AS plan_a_date,
  ${day(`${alias}.plan_b_date`)} AS plan_b_date, ${alias}.selected_plan, ${day(`${alias}.planted_date`)} AS planted_date,
  ${alias}.planted_date_source, ${day(`${alias}.expected_harvest_date`)} AS expected_harvest_date,
  ${alias}.estimate, ${alias}.harvest, ${alias}.water, ${alias}.alerts, ${alias}.version, ${alias}.created_at, ${alias}.updated_at`;
const activityFields = (alias = "a") => `${alias}.id, ${alias}.cycle_id, ${day(`${alias}.activity_date`)} AS activity_date,
  ${alias}.activity_type, ${alias}.note, ${alias}.cost_baht, ${alias}.created_at`;

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function requireBody(body, allowed) {
  if (!isPlainObject(body) || Object.keys(body).some((key) => !allowed.has(key))) throw createHttpError(400, BAD_INPUT);
  return body;
}

function requireUuid(value) {
  if (typeof value !== "string" || !UUID.test(value)) throw createHttpError(400, "รหัสข้อมูลไม่ถูกต้อง");
  return value;
}

function readDate(value) {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw createHttpError(400, "รูปแบบวันที่ไม่ถูกต้อง");
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw createHttpError(400, "รูปแบบวันที่ไม่ถูกต้อง");
  return value;
}

function readText(value, max) {
  if (value == null) return "";
  if (typeof value !== "string" || [...value.trim()].length > max) throw createHttpError(400, "ข้อความยาวเกินไป");
  return value.trim();
}

function readChoice(value, allowed) {
  if (value == null || value === "") return null;
  if (!allowed.includes(value)) throw createHttpError(400, BAD_INPUT);
  return value;
}

function readJson(value, { nullable = true } = {}) {
  if (value == null && nullable) return null;
  if (!isPlainObject(value)) throw createHttpError(400, BAD_INPUT);
  const text = JSON.stringify(value);
  if (Buffer.byteLength(text, "utf8") > MAX_JSON_BYTES) throw createHttpError(400, "ข้อมูลมีขนาดใหญ่เกินไป");
  return text;
}

function readVersion(value, minimum) {
  if (!Number.isInteger(value) || value < minimum || value > 2147483646) throw createHttpError(400, BAD_INPUT);
  return value;
}

function readCycle(payload) {
  requireBody(payload, CYCLE_KEYS);
  if (!SAVE_STATUSES.has(payload.status) || !["rice", "maize"].includes(payload.cropType)) throw createHttpError(400, BAD_INPUT);
  if (payload.calcVariety != null && !/^[a-z0-9_]{1,40}$/.test(payload.calcVariety)) throw createHttpError(400, BAD_INPUT);
  const cycle = {
    version: readVersion(payload.version, 0),
    status: payload.status,
    values: [
      payload.status, payload.cropType, readText(payload.varietyName, 200), payload.calcVariety ?? null,
      readText(payload.method, 60), readDate(payload.planADate), readDate(payload.planBDate),
      readChoice(payload.selectedPlan, ["A", "B"]), readDate(payload.plantedDate),
      readChoice(payload.plantedDateSource, ["parcel", "plan"]), readDate(payload.expectedHarvestDate),
      readJson(payload.estimate), readJson(payload.harvest), readJson(payload.water),
      readJson(payload.alerts ?? {}, { nullable: false }),
    ],
  };
  const needsPlanting = cycle.status === "planted" || cycle.status === "harvested";
  if (needsPlanting && !cycle.values[8]) throw createHttpError(400, "กรุณาระบุวันที่ปลูก");
  if (cycle.status === "harvested" ? cycle.values[12] === null : cycle.values[12] !== null) throw createHttpError(400, BAD_INPUT);
  return cycle;
}

function mapActivity(row) {
  return { id: row.id, cycleId: row.cycle_id, date: row.activity_date, type: row.activity_type, note: row.note || "",
    costBaht: row.cost_baht == null ? null : Number(row.cost_baht), createdAt: row.created_at };
}

function mapCycle(row, activities = []) {
  return {
    id: row.id, parcelId: row.parcel_id, status: row.status, cropType: row.crop_type,
    varietyName: row.variety_name || "", calcVariety: row.calc_variety ?? null, method: row.method || "",
    planADate: row.plan_a_date ?? null, planBDate: row.plan_b_date ?? null, selectedPlan: row.selected_plan ?? null,
    plantedDate: row.planted_date ?? null, plantedDateSource: row.planted_date_source ?? null,
    expectedHarvestDate: row.expected_harvest_date ?? null, estimate: row.estimate ?? null, harvest: row.harvest ?? null,
    water: row.water ?? null, alerts: row.alerts || {}, version: Number(row.version),
    createdAt: row.created_at, updatedAt: row.updated_at, activities,
  };
}

function translate(error) {
  if (error?.statusCode) return error;
  if (error?.code === "42P01") return createHttpError(503, "ระบบบันทึกแผนยังไม่พร้อม");
  if (error?.code === "23505") return createHttpError(409, CONFLICT);
  if (["23514", "22P02", "22003"].includes(error?.code)) return createHttpError(400, BAD_INPUT);
  return error;
}

async function run(work) {
  try { return await work(); } catch (error) { throw translate(error); }
}

function transaction(database, work) {
  return run(async () => {
    const client = await database.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await work(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch { /* Keep the first error. */ }
      throw error;
    } finally {
      client.release();
    }
  });
}

// Holds the parcel until commit, so a delete in progress cannot leave a new plan behind.
async function lockOwnedParcel(client, userId, parcelId) {
  const result = await client.query(
    "SELECT id FROM app.parcels WHERE id = $1 AND owner_user_id = $2 FOR SHARE", [parcelId, userId]);
  if (!result.rows[0]) throw createHttpError(404, "ไม่พบแปลงนี้");
}

async function lockOpenCycle(client, userId, parcelId) {
  const result = await client.query(`SELECT ${cycleFields()} FROM app.crop_cycles AS c
    WHERE c.parcel_id = $1 AND c.owner_user_id = $2 AND c.status <> 'closed' FOR UPDATE`, [parcelId, userId]);
  return result.rows[0] || null;
}

async function readActivities(client, cycleId) {
  const result = await client.query(`SELECT ${activityFields()} FROM app.crop_activities AS a
    WHERE a.cycle_id = $1 ORDER BY a.activity_date DESC, a.created_at DESC, a.id`, [cycleId]);
  return result.rows.map(mapActivity);
}

async function loadPlanning(userId, database = db) {
  requireUuid(userId);
  return run(async () => {
    const cycles = await database.query(`SELECT ${cycleFields()}
      FROM app.crop_cycles AS c
      JOIN app.parcels AS p ON p.id = c.parcel_id AND p.owner_user_id = c.owner_user_id
      WHERE c.owner_user_id = $1 ORDER BY c.created_at DESC, c.id`, [userId]);
    const activities = await database.query(`SELECT ${activityFields()}
      FROM app.crop_activities AS a
      JOIN app.crop_cycles AS c ON c.id = a.cycle_id
      JOIN app.parcels AS p ON p.id = c.parcel_id AND p.owner_user_id = c.owner_user_id
      WHERE c.owner_user_id = $1 ORDER BY a.activity_date DESC, a.created_at DESC, a.id`, [userId]);
    const planning = await database.query(
      "SELECT settings, survey, survey_submitted_at FROM app.user_planning WHERE user_id = $1", [userId]);
    const byCycle = new Map();
    for (const row of activities.rows) byCycle.set(row.cycle_id, [...(byCycle.get(row.cycle_id) || []), mapActivity(row)]);
    const saved = planning.rows[0];
    return {
      cycles: cycles.rows.map((row) => mapCycle(row, byCycle.get(row.id))),
      settings: saved?.settings || {}, survey: saved?.survey || {}, surveySubmittedAt: saved?.survey_submitted_at || null,
      contact: await readContact(userId, database),
    };
  });
}

async function saveCycle(userId, parcelId, payload, database = db) {
  requireUuid(userId);
  requireUuid(parcelId);
  const cycle = readCycle(payload);
  return transaction(database, async (client) => {
    await lockOwnedParcel(client, userId, parcelId);
    const open = await lockOpenCycle(client, userId, parcelId);
    if (Number(open?.version || 0) !== cycle.version) throw createHttpError(409, CONFLICT);
    if (!open) {
      if (cycle.status === "harvested") throw createHttpError(400, BAD_INPUT);
      const created = await client.query(`INSERT INTO app.crop_cycles AS c (parcel_id, owner_user_id, status, crop_type,
        variety_name, calc_variety, method, plan_a_date, plan_b_date, selected_plan, planted_date, planted_date_source,
        expected_harvest_date, estimate, harvest, water, alerts)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8::date, $9::date, $10, $11::date, $12, $13::date,
          $14::jsonb, $15::jsonb, $16::jsonb, $17::jsonb) RETURNING ${cycleFields()}`, [parcelId, userId, ...cycle.values]);
      return mapCycle(created.rows[0]);
    }
    if (!NEXT_STATUS[open.status].has(cycle.status)) throw createHttpError(409, "สถานะรอบปลูกเปลี่ยนไปแล้ว");
    const updated = await client.query(`UPDATE app.crop_cycles AS c SET status = $3, crop_type = $4, variety_name = $5,
      calc_variety = $6, method = $7, plan_a_date = $8::date, plan_b_date = $9::date, selected_plan = $10,
      planted_date = $11::date, planted_date_source = $12, expected_harvest_date = $13::date, estimate = $14::jsonb,
      harvest = $15::jsonb, water = $16::jsonb, alerts = $17::jsonb, version = c.version + 1
      WHERE c.id = $1 AND c.owner_user_id = $2 AND c.version = $18 RETURNING ${cycleFields()}`,
    [open.id, userId, ...cycle.values, cycle.version]);
    if (!updated.rows[0]) throw createHttpError(409, CONFLICT);
    return mapCycle(updated.rows[0], await readActivities(client, open.id));
  });
}

async function closeCycle(userId, parcelId, payload, database = db) {
  requireUuid(userId);
  requireUuid(parcelId);
  const version = readVersion(requireBody(payload, new Set(["version"])).version, 1);
  return transaction(database, async (client) => {
    await lockOwnedParcel(client, userId, parcelId);
    const open = await lockOpenCycle(client, userId, parcelId);
    if (!open || Number(open.version) !== version) throw createHttpError(409, CONFLICT);
    if (open.status !== "harvested") throw createHttpError(409, "เริ่มรอบใหม่ได้หลังบันทึกผลผลิต");
    const closed = await client.query(`UPDATE app.crop_cycles AS c SET status = 'closed', version = c.version + 1
      WHERE c.id = $1 AND c.owner_user_id = $2 RETURNING ${cycleFields()}`, [open.id, userId]);
    const created = await client.query(`INSERT INTO app.crop_cycles AS c
      (parcel_id, owner_user_id, status, crop_type, variety_name, calc_variety, water)
      SELECT o.parcel_id, o.owner_user_id, 'planning', o.crop_type, o.variety_name, o.calc_variety, o.water
      FROM app.crop_cycles AS o WHERE o.id = $1 RETURNING ${cycleFields()}`, [open.id]);
    return { closed: mapCycle(closed.rows[0], await readActivities(client, open.id)), cycle: mapCycle(created.rows[0]) };
  });
}

async function saveActivity(userId, activityId, payload, database = db) {
  requireUuid(userId);
  requireUuid(activityId);
  requireBody(payload, ACTIVITY_KEYS);
  const cycleId = requireUuid(payload.cycleId);
  const date = readDate(payload.date);
  if (!date || !ACTIVITY_TYPES.has(payload.type)) throw createHttpError(400, "กรุณาเลือกงานและวันที่ทำ");
  const note = readText(payload.note, 1000);
  const cost = payload.costBaht == null || payload.costBaht === "" ? null : payload.costBaht;
  if (cost !== null && (typeof cost !== "number" || !Number.isFinite(cost) || cost < 0 || cost > MAX_COST)) {
    throw createHttpError(400, "ค่าใช้จ่ายไม่ถูกต้อง");
  }
  return transaction(database, async (client) => {
    const owned = await client.query(`SELECT c.status FROM app.crop_cycles AS c
      JOIN app.parcels AS p ON p.id = c.parcel_id AND p.owner_user_id = c.owner_user_id
      WHERE c.id = $1 AND c.owner_user_id = $2 FOR SHARE OF c, p`, [cycleId, userId]);
    if (!owned.rows[0]) throw createHttpError(404, "ไม่พบรอบปลูกนี้");
    if (owned.rows[0].status === "closed") throw createHttpError(409, "รอบปลูกนี้ปิดแล้ว");
    // The id is made on the phone, so sending the same job again updates it.
    const saved = await client.query(`INSERT INTO app.crop_activities AS a
      (id, cycle_id, activity_date, activity_type, note, cost_baht) VALUES ($1, $2, $3::date, $4, $5, $6)
      ON CONFLICT (id) DO UPDATE SET activity_date = EXCLUDED.activity_date, activity_type = EXCLUDED.activity_type,
        note = EXCLUDED.note, cost_baht = EXCLUDED.cost_baht
      WHERE a.cycle_id = EXCLUDED.cycle_id RETURNING ${activityFields()}`, [activityId, cycleId, date, payload.type, note, cost]);
    if (!saved.rows[0]) throw createHttpError(404, "ไม่พบงานนี้");
    return mapActivity(saved.rows[0]);
  });
}

async function deleteActivity(userId, activityId, database = db) {
  requireUuid(userId);
  requireUuid(activityId);
  return transaction(database, async (client) => {
    const owned = await client.query(`SELECT c.status FROM app.crop_activities AS a
      JOIN app.crop_cycles AS c ON c.id = a.cycle_id
      JOIN app.parcels AS p ON p.id = c.parcel_id AND p.owner_user_id = c.owner_user_id
      WHERE a.id = $1 AND c.owner_user_id = $2 FOR SHARE OF c, p`, [activityId, userId]);
    if (!owned.rows[0]) throw createHttpError(404, "ไม่พบงานนี้");
    if (owned.rows[0].status === "closed") throw createHttpError(409, "รอบปลูกนี้ปิดแล้ว");
    await client.query("DELETE FROM app.crop_activities WHERE id = $1", [activityId]);
    return { deleted: true };
  });
}

async function saveSettings(userId, settings, database = db) {
  requireUuid(userId);
  const value = readJson(settings, { nullable: false });
  return run(async () => {
    const result = await database.query(`INSERT INTO app.user_planning AS u (user_id, settings) VALUES ($1, $2::jsonb)
      ON CONFLICT (user_id) DO UPDATE SET settings = EXCLUDED.settings RETURNING u.settings`, [userId, value]);
    return result.rows[0].settings;
  });
}

async function saveSurvey(userId, answers, database = db) {
  requireUuid(userId);
  const value = readJson(answers, { nullable: false });
  return run(async () => {
    const result = await database.query(`INSERT INTO app.user_planning AS u (user_id, survey, survey_submitted_at)
      VALUES ($1, $2::jsonb, now()) ON CONFLICT (user_id) DO UPDATE
      SET survey = EXCLUDED.survey, survey_submitted_at = now() RETURNING u.survey, u.survey_submitted_at`, [userId, value]);
    return { survey: result.rows[0].survey, surveySubmittedAt: result.rows[0].survey_submitted_at };
  });
}

async function readContact(userId, database) {
  const result = await database.query(`SELECT address_moo, address_village, address_subdistrict, address_district, phone
    FROM app.users WHERE id = $1`, [userId]);
  const row = result.rows[0] || {};
  return { moo: row.address_moo == null ? null : Number(row.address_moo), village: row.address_village ?? null,
    subdistrict: row.address_subdistrict ?? null, district: row.address_district ?? null, phone: row.phone ?? null };
}

async function saveContact(userId, contact, database = db) {
  requireUuid(userId);
  const values = normalizeOwnerContact(contact);
  return run(async () => {
    const current = await readContact(userId, database);
    const next = { ...current, ...values };
    await database.query(`UPDATE app.users SET address_moo = $2, address_village = $3, address_subdistrict = $4,
      address_district = $5, phone = $6, updated_at = now() WHERE id = $1`,
    [userId, next.moo, next.village, next.subdistrict, next.district, next.phone]);
    return readContact(userId, database);
  });
}

module.exports = { loadPlanning, saveCycle, closeCycle, saveActivity, deleteActivity, saveSettings, saveSurvey, saveContact };
