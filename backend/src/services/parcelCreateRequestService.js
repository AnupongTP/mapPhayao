const { createHash } = require('node:crypto');
const db = require('../config/database');
const createHttpError = require('../utils/httpError');

function requestError(status, code, message) {
  const error = createHttpError(status, message);
  error.code = code;
  return error;
}

function validateClientRequestId(value) {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw requestError(400, 'INVALID_CLIENT_REQUEST_ID', 'Invalid create request ID');
  }
  return value.toLowerCase();
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}

function normalizeCreateFingerprint(payload) {
  // Deferred import shares the exact create validators without a load-time cycle.
  const normalized = require('./parcelService')._private.normalizeCreatePayload(payload);
  return createHash('sha256').update(JSON.stringify(canonical(normalized))).digest('hex');
}

async function findOwnedCreateResult(ownerId, key, { client = db } = {}) {
  key = validateClientRequestId(key);
  const result = await client.query(`
    SELECT parcel_id, mirror_completed_at FROM app.parcel_create_requests
    WHERE owner_user_id = $1 AND client_request_id = $2;
  `, [ownerId, key]);
  if (!result.rows[0]) return { kind: 'missing' };
  if (!result.rows[0].parcel_id) return { kind: 'deleted' };
  try {
    const parcel = await require('./parcelService').getOwnedParcelById(result.rows[0].parcel_id, ownerId, client);
    return { kind: 'created', parcel, mirrorPending: !result.rows[0].mirror_completed_at };
  } catch (error) {
    // Deletion can commit between the ledger read and parcel read.
    if (error.statusCode === 404) return { kind: 'deleted' };
    throw error;
  }
}

async function claimCreateRequest(ownerId, key, fingerprint, client) {
  const inserted = await client.query(`
    INSERT INTO app.parcel_create_requests (owner_user_id, client_request_id, fingerprint)
    VALUES ($1, $2, $3) ON CONFLICT (owner_user_id, client_request_id) DO NOTHING
    RETURNING client_request_id;
  `, [ownerId, key, fingerprint]);
  if (inserted.rows.length) return { kind: 'claimed' };
  // INSERT waits for a concurrent claim to commit/rollback; this statement gets
  // a fresh READ COMMITTED snapshot and locks the now-complete ledger row.
  const result = await client.query(`
    SELECT fingerprint, parcel_id FROM app.parcel_create_requests
    WHERE owner_user_id = $1 AND client_request_id = $2 FOR UPDATE;
  `, [ownerId, key]);
  const row = result.rows[0];
  if (!row || row.fingerprint !== fingerprint) {
    throw requestError(409, 'CREATE_REQUEST_PAYLOAD_CONFLICT', 'Create request payload conflicts with the original request');
  }
  if (!row.parcel_id) throw requestError(410, 'CREATE_REQUEST_PARCEL_DELETED', 'Created parcel was deleted');
  const parcel = await require('./parcelService').getOwnedParcelById(row.parcel_id, ownerId, client);
  return { kind: 'created', parcel };
}

async function completeCreateRequest(ownerId, key, parcelId, client) {
  await client.query(`
    UPDATE app.parcel_create_requests SET parcel_id = $3, updated_at = now()
    WHERE owner_user_id = $1 AND client_request_id = $2;
  `, [ownerId, key, parcelId]);
}

// Called only with the trusted parcel returned by create, under its mutation lock.
async function isMirrorComplete(parcelId, key, client) {
  const result = await client.query(`
    SELECT mirror_completed_at FROM app.parcel_create_requests
    WHERE parcel_id = $1 AND client_request_id = $2;
  `, [parcelId, key]);
  return Boolean(result.rows[0]?.mirror_completed_at);
}

async function markMirrorComplete(parcelId, key, client) {
  await client.query(`
    UPDATE app.parcel_create_requests SET mirror_completed_at = now()
    WHERE parcel_id = $1 AND client_request_id = $2 AND mirror_completed_at IS NULL;
  `, [parcelId, key]);
}

module.exports = { normalizeCreateFingerprint, validateClientRequestId, findOwnedCreateResult,
  claimCreateRequest, completeCreateRequest, requestError, isMirrorComplete, markMirrorComplete };
