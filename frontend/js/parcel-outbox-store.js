(function (root) {
  'use strict';
  // Loading this module does not open storage. Callers prepare Blobs before enqueue.
  // Worker mutations use { workerId, now?: epochMilliseconds } as the final argument.
  // Mint a fresh workerId per claim; never reuse it after release/lease loss.
  // An unguarded mutation is only for idle UI work and rejects an active lease.
  // complete removes the local row + Blobs; its caller verifies remote success first.
  const DB_NAME = 'map-parcel-outbox';
  const DB_VERSION = 1;
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const STATES = new Set(['queued', 'waiting_network', 'waiting_auth', 'validating', 'analyzing', 'creating_parcel', 'uploading_photos', 'retry_wait', 'needs_attention', 'awaiting_confirmation', 'completed']);
  const PAYLOAD_FIELDS = new Set(['geometry', 'parcelName', 'cropType', 'riceVariety', 'plantingDate', 'note', 'waterSources', 'waterSourceOther', 'recorderRole', 'landownerFirstName', 'landownerLastName']);
  const PATCH_FIELDS = new Set(['createPayload', 'createDispatched', 'createDefinitivelyRejected', 'state', 'retryRound', 'retryAt', 'serverParcel', 'mirrorPending', 'lastSafeError']);
  const PHOTO_FIELDS = new Set(['state', 'attemptCount', 'lastAttemptAt', 'acknowledgedReference', 'lastSafeError']);
  const PHOTO_STATES = new Set(['pending', 'uploading', 'uploaded', 'ambiguous', 'needs_attention']);
  let connection = null;
  let opening = null;

  function error(code) {
    const messages = {
      OUTBOX_STORAGE_BLOCKED: 'กรุณาปิดหน้า FarmTech อื่นแล้วลองบันทึกอีกครั้ง',
      OUTBOX_STORAGE_UNAVAILABLE: 'บันทึกในเครื่องไม่ได้ กรุณาตรวจสอบพื้นที่และการอนุญาตจัดเก็บข้อมูล',
      OUTBOX_PHOTO_UNREADABLE: 'รูปในเครื่องเสีย กรุณาลบแล้วเลือกรูปใหม่',
      OUTBOX_NOT_FOUND: 'ไม่พบรายการของบัญชีปัจจุบัน',
      OUTBOX_INVALID_CHANGE: 'ข้อมูลคิวไม่ถูกต้องหรือยังแก้ไขไม่ได้',
      OUTBOX_LEASE_LOST: 'รายการกำลังทำงานในหน้าอื่น กรุณาลองใหม่ภายหลัง',
    };
    return Object.assign(new Error(messages[code]), { code });
  }
  function invalid() { throw error('OUTBOX_INVALID_CHANGE'); }
  async function readBlobBytes(blob, code) {
    try {
      const bytes = await blob.arrayBuffer();
      if (!(bytes instanceof root.ArrayBuffer)) throw error(code);
      return bytes;
    } catch (_) { throw error(code); }
  }
  function uuid(value) { if (typeof value !== 'string' || !UUID.test(value)) invalid(); return value.toLowerCase(); }
  function finite(value) { return Number.isFinite(value) && value >= 0; }
  // Store only JSON business/checkpoint data. Credentials and temporary URLs never belong here.
  function json(value) {
    if (value === null || typeof value === 'boolean') return value;
    if (typeof value === 'string') { if (/^blob:/i.test(value)) invalid(); return value; }
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (Array.isArray(value)) return value.map(json);
    if (value && Object.getPrototypeOf(value) === Object.prototype) {
      const result = {};
      for (const [key, item] of Object.entries(value)) {
        if (/token|authorization|line_?user_?id|secret|password|objecturl|__proto__|constructor|prototype/i.test(key)) invalid();
        result[key] = json(item);
      }
      return result;
    }
    invalid();
  }
  function payload(value) {
    if (!value || Object.getPrototypeOf(value) !== Object.prototype || Object.keys(value).some(key => !PAYLOAD_FIELDS.has(key))) invalid();
    return json(value);
  }
  function connect() {
    if (connection) return Promise.resolve(connection);
    if (opening) return opening;
    const pending = new Promise((resolve, reject) => {
      let request, rejected = false;
      const fail = code => { rejected = true; reject(error(code)); };
      try { request = root.indexedDB.open(DB_NAME, DB_VERSION); } catch { fail('OUTBOX_STORAGE_UNAVAILABLE'); return; }
      request.onblocked = () => fail('OUTBOX_STORAGE_BLOCKED');
      request.onerror = () => fail('OUTBOX_STORAGE_UNAVAILABLE');
      request.onupgradeneeded = () => {
        // A blocked request may finish after callers have already received an error.
        if (rejected) { request.transaction.abort(); return; }
        const db = request.result;
        if (!db.objectStoreNames.contains('outbox')) {
          const store = db.createObjectStore('outbox', { keyPath: 'localId' });
          store.createIndex('byUser', 'profileUserId');
          store.createIndex('byUserState', ['profileUserId', 'state']);
        }
        if (!db.objectStoreNames.contains('outboxPhotos')) {
          const store = db.createObjectStore('outboxPhotos', { keyPath: ['localId', 'clientPhotoId'] });
          store.createIndex('byLocalId', 'localId');
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        if (rejected) { db.close(); return; }
        db.onversionchange = () => { db.close(); if (connection === db) connection = null; };
        db.onclose = () => { if (connection === db) connection = null; };
        connection = db;
        resolve(db);
      };
    });
    opening = pending;
    pending.then(() => { if (opening === pending) opening = null; }, () => { if (opening === pending) opening = null; });
    return pending;
  }
  // All operations/callbacks inside this boundary are synchronous IndexedDB work.
  // Promise resolution waits for commit, never merely a request's success event.
  async function transaction(names, mode, work) {
    const db = await connect();
    return new Promise((resolve, reject) => {
      let tx, result, failure;
      try { tx = db.transaction(names, mode, mode === 'readwrite' ? { durability: 'strict' } : {}); } catch { reject(error('OUTBOX_STORAGE_UNAVAILABLE')); return; }
      const abort = reason => { failure = typeof reason?.code === 'string' && reason.code.startsWith('OUTBOX_') ? reason : error('OUTBOX_STORAGE_UNAVAILABLE'); try { tx.abort(); } catch { /* Already aborted. */ } };
      const guard = callback => event => { try { callback(event); } catch (reason) { abort(reason); } };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(failure || error('OUTBOX_STORAGE_UNAVAILABLE'));
      tx.onerror = () => { /* Request errors abort by default; onabort reports safely. */ };
      try { work(tx, value => { result = value; }, guard); } catch (reason) { abort(reason); }
    });
  }
  function owned(tx, id, user, guard, callback, missing = null) {
    const request = tx.objectStore('outbox').get(id);
    request.onsuccess = guard(() => {
      const item = request.result;
      if (!item || item.profileUserId !== user) { if (missing) missing(); else throw error('OUTBOX_NOT_FOUND'); return; }
      callback(item);
    });
  }
  function fence(item, options) {
    const now = options?.now ?? Date.now();
    if (!finite(now)) invalid();
    if (options) {
      if (!options.workerId || item.leaseOwner !== options.workerId || !(item.leaseUntil > now)) throw error('OUTBOX_LEASE_LOST');
    } else if (item.leaseOwner && item.leaseUntil > now) throw error('OUTBOX_LEASE_LOST');
  }
  async function enqueue(input) {
    const id = uuid(input.localId), user = uuid(input.profileUserId), key = uuid(input.clientRequestId);
    const createPayload = payload(input.createPayload);
    if (!Array.isArray(input.photos) || input.photos.length > 5) invalid();
    const ids = new Set();
    const sourcePhotos = input.photos.map((photo, ordinal) => {
      const clientPhotoId = uuid(photo.clientPhotoId);
      if (ids.has(clientPhotoId) || !(photo.blob instanceof root.Blob)) invalid();
      ids.add(clientPhotoId);
      return { localId: id, clientPhotoId, ordinal, blob: photo.blob };
    });
    const photos = await Promise.all(sourcePhotos.map(async photo => {
      const bytes = await readBlobBytes(photo.blob, 'OUTBOX_STORAGE_UNAVAILABLE');
      return { localId: photo.localId, clientPhotoId: photo.clientPhotoId, ordinal: photo.ordinal,
        bytes, mimeType: photo.blob.type, size: bytes.byteLength, state: 'pending', attemptCount: 0,
        lastAttemptAt: null, acknowledgedReference: null };
    }));
    const now = Date.now();
    const item = { schemaVersion: 1, localId: id, clientRequestId: key, profileUserId: user, createPayload, createdAt: now, updatedAt: now, createDispatched: false, createDefinitivelyRejected: false, state: 'queued', retryRound: 0, retryAt: null, serverParcel: null, leaseOwner: null, leaseUntil: null, lastSafeError: null };
    return transaction(['outbox', 'outboxPhotos'], 'readwrite', (tx, done, guard) => {
      const store = tx.objectStore('outbox'), request = store.get(id);
      request.onsuccess = guard(() => {
        if (request.result) {
          if (request.result.profileUserId !== user) throw error('OUTBOX_NOT_FOUND');
          done(request.result); return;
        }
        store.add(item);
        photos.forEach(photo => tx.objectStore('outboxPhotos').add(photo));
        done(item);
      });
    });
  }
  async function list(profileUserId) {
    const user = uuid(profileUserId);
    return transaction(['outbox'], 'readonly', (tx, done, guard) => {
      const request = tx.objectStore('outbox').index('byUser').getAll(user);
      request.onsuccess = guard(() => done(request.result.sort((a,b) => a.createdAt - b.createdAt || a.localId.localeCompare(b.localId))));
    });
  }
  async function get(localId, profileUserId) {
    const id = uuid(localId), user = uuid(profileUserId);
    return transaction(['outbox'], 'readonly', (tx, done, guard) => owned(tx,id,user,guard,done,() => done(null)));
  }
  async function getPhotos(localId, profileUserId) {
    const id = uuid(localId), user = uuid(profileUserId);
    return transaction(['outbox', 'outboxPhotos'], 'readonly', (tx, done, guard) => owned(tx,id,user,guard,() => {
      const request = tx.objectStore('outboxPhotos').index('byLocalId').getAll(id);
      request.onsuccess = guard(() => done(request.result.sort((a,b) => a.ordinal-b.ordinal).map(row => ({
        ...row,
        ...(row.bytes instanceof root.ArrayBuffer ? {blob:new root.Blob([row.bytes], {type:row.mimeType})} : {}),
      }))));
    },() => done([])));
  }
  // WebKit can lose the data behind a Blob kept in IndexedDB, and re-putting such a row fails.
  // Convert old Blob rows to bytes; a Blob that can no longer be read leaves the row.
  async function migrateLegacyPhotos(localId, profileUserId, options) {
    const id = uuid(localId), user = uuid(profileUserId);
    const rows = await transaction(['outbox','outboxPhotos'], 'readonly', (tx,done,guard) => owned(tx,id,user,guard,() => {
      const request = tx.objectStore('outboxPhotos').index('byLocalId').getAll(id);
      request.onsuccess = guard(() => done(request.result));
    },() => done([])));
    const legacy = rows.filter(row => !(row.bytes instanceof root.ArrayBuffer) && row.blob instanceof root.Blob);
    if (!legacy.length) return 0;
    const converted = new Map();
    for (const row of legacy) {
      try {
        const bytes = await row.blob.arrayBuffer();
        converted.set(row.clientPhotoId, bytes instanceof root.ArrayBuffer ? bytes : null);
      } catch (_) { converted.set(row.clientPhotoId, null); }
    }
    return transaction(['outbox','outboxPhotos'], 'readwrite', (tx,done,guard) => owned(tx,id,user,guard,item => {
      fence(item,options);
      const store = tx.objectStore('outboxPhotos'), request = store.index('byLocalId').getAll(id);
      request.onsuccess = guard(() => {
        let count = 0;
        for (const row of request.result) {
          if (!converted.has(row.clientPhotoId) || row.bytes instanceof root.ArrayBuffer || !(row.blob instanceof root.Blob)) continue;
          const bytes = converted.get(row.clientPhotoId), next = {...row};
          delete next.blob;
          if (bytes) Object.assign(next, {bytes, mimeType:row.mimeType || row.blob.type, size:bytes.byteLength});
          store.put(next); count += 1;
        }
        done(count);
      });
    }));
  }
  async function patch(localId, profileUserId, changes, options) {
    const id = uuid(localId), user = uuid(profileUserId);
    if (!changes || Object.getPrototypeOf(changes) !== Object.prototype || Object.keys(changes).some(key => !PATCH_FIELDS.has(key))) invalid();
    const updates = json(changes);
    return transaction(['outbox'], 'readwrite', (tx,done,guard) => owned(tx,id,user,guard,item => {
      fence(item,options);
      if (item.lastSafeError === 'CREATE_REQUEST_PARCEL_DELETED') invalid();
      if ('state' in updates && !STATES.has(updates.state)) invalid();
      if ('createDispatched' in updates && updates.createDispatched !== true) invalid();
      if ('createDefinitivelyRejected' in updates && (updates.createDefinitivelyRejected !== true || updates.state !== 'needs_attention' || !item.createDispatched || item.serverParcel)) invalid();
      if ('createPayload' in updates) {
        if (item.serverParcel || (item.createDispatched && !item.createDefinitivelyRejected)) invalid();
        updates.createPayload = payload(updates.createPayload);
      }
      if ('retryRound' in updates && (!Number.isInteger(updates.retryRound) || updates.retryRound < 0)) invalid();
      if ('retryAt' in updates && updates.retryAt !== null && !finite(updates.retryAt)) invalid();
      if ('mirrorPending' in updates && typeof updates.mirrorPending !== 'boolean') invalid();
      // Persist true before EACH dispatch; this revokes an earlier definitive rejection.
      if (updates.createDispatched === true) updates.createDefinitivelyRejected = false;
      Object.assign(item,updates,{updatedAt:Date.now()});
      tx.objectStore('outbox').put(item); done(item);
    }));
  }
  async function patchPhoto(localId, profileUserId, clientPhotoId, changes, options) {
    const id = uuid(localId), user = uuid(profileUserId), photoId = uuid(clientPhotoId);
    if (!changes || Object.getPrototypeOf(changes) !== Object.prototype || Object.keys(changes).some(key => !PHOTO_FIELDS.has(key))) invalid();
    const updates = json(changes);
    if ('state' in updates && !PHOTO_STATES.has(updates.state)) invalid();
    if ('attemptCount' in updates && (!Number.isInteger(updates.attemptCount) || updates.attemptCount < 0)) invalid();
    if ('lastAttemptAt' in updates && updates.lastAttemptAt !== null && (!finite(updates.lastAttemptAt) || updates.lastAttemptAt < 0)) invalid();
    return transaction(['outbox', 'outboxPhotos'], 'readwrite', (tx,done,guard) => owned(tx,id,user,guard,item => {
      fence(item,options);
      const store = tx.objectStore('outboxPhotos'), request = store.get([id,photoId]);
      request.onsuccess = guard(() => {
        if (!request.result) throw error('OUTBOX_NOT_FOUND');
        const photo = Object.assign(request.result, updates);
        store.put(photo); item.updatedAt=Date.now(); tx.objectStore('outbox').put(item); done(photo);
      });
    }));
  }
  // Explicit local correction only: preserve the key and all acknowledged remote work.
  async function repair(localId, profileUserId, changes, options) {
    const id = uuid(localId), user = uuid(profileUserId);
    if (!changes || Object.keys(changes).some(key => !['createPayload','photos'].includes(key)) ||
        !Array.isArray(changes.photos) || changes.photos.length > 5 || typeof options?.isCurrentUser !== 'function') invalid();
    const nextPayload = 'createPayload' in changes ? payload(changes.createPayload) : null;
    const ids = new Set();
    const selection = changes.photos.map(photo => {
      const clientPhotoId = uuid(photo.clientPhotoId);
      if (ids.has(clientPhotoId)) invalid();
      ids.add(clientPhotoId);
      if ('blob' in photo && !(photo.blob instanceof root.Blob)) invalid();
      return {clientPhotoId, blob:photo.blob};
    });
    const snapshot = await transaction(['outbox','outboxPhotos'], 'readonly', (tx,done,guard) => owned(tx,id,user,guard,item => {
      let accountRows, previousRows, pending = 2;
      const finish = () => { if (--pending === 0) done({item, accountRows, previousRows}); };
      const account = tx.objectStore('outbox').index('byUser').getAll(user);
      account.onsuccess = guard(() => { accountRows = account.result; finish(); });
      const photos = tx.objectStore('outboxPhotos').index('byLocalId').getAll(id);
      photos.onsuccess = guard(() => { previousRows = photos.result; finish(); });
    },() => done(null)));
    if (snapshot) {
      const {item, accountRows, previousRows} = snapshot;
      fence(item);
      if (item.lastSafeError === 'CREATE_REQUEST_PARCEL_DELETED' || !options.isCurrentUser() || item.updatedAt !== options.expectedUpdatedAt || item.state !== 'needs_attention' ||
          (!item.serverParcel && item.createDispatched && !item.createDefinitivelyRejected) ||
          (nextPayload && item.serverParcel)) invalid();
      if (accountRows.some(row => row.leaseOwner && row.leaseUntil > Date.now())) throw error('OUTBOX_LEASE_LOST');
      if (previousRows.some(photo => ['ambiguous','uploading'].includes(photo.state))) invalid();
      if (previousRows.some(photo => (photo.state === 'uploaded' || photo.acknowledgedReference) && !ids.has(photo.clientPhotoId))) invalid();
    }
    const preparedSelection = await Promise.all(selection.map(async selected => {
      const old = snapshot?.previousRows.find(photo => photo.clientPhotoId === selected.clientPhotoId);
      if (old) {
        if (selected.blob) return selected;
        if (old.bytes instanceof root.ArrayBuffer) return {...selected, bytes:old.bytes, mimeType:old.mimeType, size:old.size};
        const confirmed = old.state === 'uploaded' || Boolean(old.acknowledgedReference);
        if (old.blob instanceof root.Blob) {
          try {
            const bytes = await readBlobBytes(old.blob, 'OUTBOX_PHOTO_UNREADABLE');
            return {...selected, bytes, mimeType:old.mimeType || old.blob.type, size:bytes.byteLength};
          } catch (reason) {
            // A confirmed photo is never sent again, so a lost Blob only has to leave the row.
            if (!confirmed) throw reason;
            return {...selected, dropBlob:true};
          }
        }
        if (!confirmed) throw error('OUTBOX_PHOTO_UNREADABLE');
        return selected;
      }
      if (!selected.blob) return selected;
      const bytes = await readBlobBytes(selected.blob, 'OUTBOX_STORAGE_UNAVAILABLE');
      return {...selected, bytes, mimeType:selected.blob.type, size:bytes.byteLength};
    }));
    return transaction(['outbox','outboxPhotos'], 'readwrite', (tx,done,guard) => owned(tx,id,user,guard,item => {
      fence(item);
      if (item.lastSafeError === 'CREATE_REQUEST_PARCEL_DELETED' || !options.isCurrentUser() || item.updatedAt !== options.expectedUpdatedAt || item.state !== 'needs_attention' ||
          (!item.serverParcel && item.createDispatched && !item.createDefinitivelyRejected) ||
          (nextPayload && item.serverParcel)) invalid();
      const account = tx.objectStore('outbox').index('byUser').getAll(user);
      account.onsuccess = guard(() => {
        if (account.result.some(row => row.leaseOwner && row.leaseUntil > Date.now())) throw error('OUTBOX_LEASE_LOST');
        const photos = tx.objectStore('outboxPhotos'), request = photos.index('byLocalId').getAll(id);
        request.onsuccess = guard(() => {
          if (!options.isCurrentUser()) invalid();
          const previous = request.result;
          if (previous.some(photo => ['ambiguous','uploading'].includes(photo.state))) invalid();
          if (previous.some(photo => (photo.state === 'uploaded' || photo.acknowledgedReference) && !ids.has(photo.clientPhotoId))) invalid();
          const rows = preparedSelection.map((selected,ordinal) => {
            const old = previous.find(photo => photo.clientPhotoId === selected.clientPhotoId);
            if (old) {
              if (selected.blob) invalid(); // Replacement always needs a new stable ID.
              const row = {...old,ordinal,...(old.state === 'needs_attention' ? {state:'pending',lastSafeError:null} : {})};
              if (selected.bytes instanceof root.ArrayBuffer) {
                row.bytes = selected.bytes;
                row.mimeType = selected.mimeType;
                row.size = selected.size;
                delete row.blob;
              }
              if (selected.dropBlob) delete row.blob;
              return row;
            }
            if (!selected.blob) invalid();
            if (!(selected.bytes instanceof root.ArrayBuffer)) invalid();
            return {localId:id,clientPhotoId:selected.clientPhotoId,ordinal,bytes:selected.bytes,mimeType:selected.mimeType,
              size:selected.size,state:'pending',attemptCount:0,lastAttemptAt:null,acknowledgedReference:null};
          });
          previous.filter(photo => !ids.has(photo.clientPhotoId)).forEach(photo => photos.delete([id,photo.clientPhotoId]));
          rows.forEach(photo => photos.put(photo));
          if (nextPayload) item.createPayload = nextPayload;
          Object.assign(item,{state:'queued',retryRound:0,retryAt:null,lastSafeError:null,updatedAt:Date.now()});
          tx.objectStore('outbox').put(item); done(item);
        });
      });
    }));
  }
  async function complete(localId, profileUserId, options) {
    const id = uuid(localId), user = uuid(profileUserId);
    return transaction(['outbox','outboxPhotos'], 'readwrite', (tx,done,guard) => owned(tx,id,user,guard,item => {
      fence(item,options);
      // Caller must verify remote completion first. Local row+Blobs disappear together.
      tx.objectStore('outbox').delete(id);
      const request=tx.objectStore('outboxPhotos').index('byLocalId').openCursor(id);
      request.onsuccess=guard(() => { const cursor=request.result; if(cursor) {cursor.delete();cursor.continue();} });
      done(undefined);
    }));
  }
  async function lease(action, localId, profileUserId, workerId, now = Date.now(), leaseMs) {
    const id=uuid(localId),user=uuid(profileUserId);
    if (typeof workerId !== 'string' || !workerId || workerId.length > 200 || !finite(now) || (action !== 'release' && (!finite(leaseMs) || leaseMs === 0 || !Number.isFinite(now+leaseMs)))) invalid();
    return transaction(['outbox'], 'readwrite', (tx,done,guard) => owned(tx,id,user,guard,item => {
      const active=item.leaseOwner && item.leaseUntil > now;
      if ((action === 'claim' && active) || (action !== 'claim' && (!active || item.leaseOwner !== workerId))) { done(false); return; }
      const writeLease = () => {
        item.leaseOwner=action === 'release' ? null : workerId;
        item.leaseUntil=action === 'release' ? null : now+leaseMs;
        item.updatedAt=Date.now(); tx.objectStore('outbox').put(item); done(true);
      };
      if (action !== 'claim') { writeLease(); return; }
      // Same readwrite transaction serializes different-item claims across tabs.
      const request = tx.objectStore('outbox').index('byUser').getAll(user);
      request.onsuccess = guard(() => {
        if (request.result.some(row => row.leaseOwner && row.leaseUntil > now)) { done(false); return; }
        writeLease();
      });
    },() => done(false)));
  }
  root.MapParcelOutboxStore = Object.freeze({
    open: async () => { await connect(); }, enqueue, list, get, getPhotos, migrateLegacyPhotos, patch, patchPhoto, repair, complete,
    claim: (id,user,worker,now,ms) => lease('claim',id,user,worker,now,ms),
    renew: (id,user,worker,now,ms) => lease('renew',id,user,worker,now,ms),
    release: (id,user,worker,now) => lease('release',id,user,worker,now),
  });
})(window);
