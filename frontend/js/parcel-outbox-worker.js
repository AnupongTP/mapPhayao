(function (window) {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const UNCONFIRMED_PHOTO_GRACE_MS = 60000;
  function failure(code, extra) { return Object.assign(new Error('ไม่สามารถส่งข้อมูลแปลงได้'), { code }, extra); }
  function check(signal) { if (signal?.aborted) throw failure('OUTBOX_CANCELLED', { name: 'AbortError' }); }
  function validParcel(value) { return value && UUID.test(value.id || '') && typeof value.parcelCode === 'string' && /^[A-Za-z0-9_-]+$/.test(value.parcelCode); }
  function readEnvelope(result) {
    if (result?.success !== true || !validParcel(result.parcel) || typeof result.mirrorPending !== 'boolean') throw failure('OUTBOX_INVALID_RESPONSE');
    // Persist only the minimum trusted identity needed for continuation, never raw response fields.
    const parcel = { id: result.parcel.id, parcelCode: result.parcel.parcelCode };
    if (typeof result.parcel.parcelName === 'string' && result.parcel.parcelName.length <= 120) parcel.parcelName = result.parcel.parcelName;
    return parcel;
  }
  function reference(value, expected) {
    if (!value || value.id !== expected || (value.fileName !== undefined && value.fileName !== expected)) return null;
    return { id: expected, fileName: expected };
  }
  async function reconcilePhoto(item, photo, context) {
    if (!context?.api || !validParcel(item.serverParcel)) throw failure('OUTBOX_INVALID_CONTEXT');
    check(context.signal);
    const result = await context.api.getMyParcel(item.serverParcel.id, { signal: context.signal, cache: 'no-store' });
    check(context.signal);
    if (result?.success !== true || result.parcel?.id !== item.serverParcel.id || !Array.isArray(result.parcel.images)) throw failure('OUTBOX_INVALID_RESPONSE');
    const expected = `${item.serverParcel.parcelCode}_${photo.clientPhotoId}.webp`;
    const found = result.parcel.images.map(value => reference(value, expected)).find(Boolean);
    return found ? { kind: 'confirmed', reference: found } : { kind: 'unresolved' };
  }
  async function sendItem(item, context = {}) {
    const { api, lease, signal } = context;
    if (!api || !lease?.workerId || typeof lease.clock !== 'function') throw failure('OUTBOX_INVALID_CONTEXT');
    const store = window.MapParcelOutboxStore;
    const options = () => { check(signal); return { workerId: lease.workerId, now: lease.clock() }; };
    const patch = async changes => { const updated = await store.patch(item.localId, item.profileUserId, changes, options()); check(signal); Object.assign(item, updated); return updated; };
    const patchPhoto = async (photo, changes) => { await store.patchPhoto(item.localId, item.profileUserId, photo.clientPhotoId, changes, options()); check(signal); Object.assign(photo, changes); };
    const progress = message => { check(signal); try { context.onProgress?.(message); } catch (_) { /* Observer cannot change durable outcomes. */ } };
    let photos = [];
    let parcelConfirmed = false;
    const saveSummary = () => {
      const summary = { parcelSaved: parcelConfirmed, parcelName: item.serverParcel?.parcelName || item.createPayload.parcelName || '',
        total: photos.length, succeeded: 0, failed: 0, ambiguous: 0, unprocessed: 0 };
      for (const photo of photos) {
        const expected = item.serverParcel && `${item.serverParcel.parcelCode}_${photo.clientPhotoId}.webp`;
        if (photo.state === 'uploaded' && reference(photo.acknowledgedReference, expected)) summary.succeeded += 1;
        else if (photo.state === 'ambiguous' || photo.state === 'uploading') summary.ambiguous += 1;
        else if (photo.state === 'needs_attention') summary.failed += 1;
        else summary.unprocessed += 1;
      }
      return summary;
    };
    const settle = async (kind, code, extra = {}) => {
      await patch({ state: kind, lastSafeError: code, ...extra });
      return { kind, ...(item.serverParcel ? { parcel: item.serverParcel } : {}), saveSummary: saveSummary() };
    };
    const scheduleUnconfirmed = async photo => {
      let lastAttemptAt = photo.lastAttemptAt;
      if (!Number.isFinite(photo.lastAttemptAt) || photo.lastAttemptAt < 0) {
        lastAttemptAt = lease.clock();
        await patchPhoto(photo, { lastAttemptAt });
      }
      await patch({ state: 'retry_wait', retryAt: lastAttemptAt + UNCONFIRMED_PHOTO_GRACE_MS,
        lastSafeError: 'OUTBOX_PHOTO_UNCONFIRMED' });
      return { kind: 'awaiting_confirmation', ...(item.serverParcel ? { parcel: item.serverParcel } : {}), saveSummary: saveSummary() };
    };
    let postDefinitivelyRejected = false;
    if (item.lastSafeError === 'CREATE_REQUEST_PARCEL_DELETED') {
      photos = await store.getPhotos(item.localId, item.profileUserId);
      check(signal);
      return { kind: 'needs_attention', saveSummary: saveSummary() };
    }
    await patch({ state: 'validating' });
    try {
      photos = await store.getPhotos(item.localId, item.profileUserId);
      check(signal);
      if (photos.length > 5) return settle('needs_attention', 'OUTBOX_PHOTO_LIMIT');
      progress('กำลังตรวจสอบสถานะการบันทึกแปลง');
      await patch({ state: 'validating' });
      let result;
      let ledgerMissing = false;
      try { result = await api.getParcelCreateRequest(item.clientRequestId, { signal, cache: 'no-store' }); }
      catch (error) {
        if (error.code !== 'CREATE_REQUEST_NOT_FOUND' || error.statusCode !== 404) throw error;
        ledgerMissing = true;
      }
      check(signal);
      if (!ledgerMissing) {
        const parcel = readEnvelope(result);
        if (item.serverParcel && item.serverParcel.id !== parcel.id) throw failure('OUTBOX_INVALID_RESPONSE');
        await patch({ serverParcel: parcel, mirrorPending: result.mirrorPending });
        parcelConfirmed = true;
      } else if (item.serverParcel) {
        return settle('needs_attention', 'OUTBOX_CREATE_LOOKUP_MISMATCH');
      }
      if (ledgerMissing && (!item.createDispatched || item.createDefinitivelyRejected)) {
        await patch({ state: 'analyzing' });
        progress('กำลังวิเคราะห์ขอบเขตแปลง');
        // Queue snapshot adapter: immutable stored EPSG:4326 geometry, actual map API contract.
        // This is independent of the interactive parcel state machine; no fabricated analysisStatus.
        const geometry = JSON.parse(JSON.stringify(item.createPayload.geometry));
        const analysis = await api.analyzePolygonArea({ name: item.createPayload.parcelName || 'แปลงใหม่', geometry }, { signal });
        check(signal);
        if (analysis?.success !== true || !Number.isFinite(analysis.parcel?.areaSquareMeters) || analysis.parcel.areaSquareMeters <= 0 ||
            !Number.isFinite(analysis.parcel.areaRai) || analysis.parcel.geometryType !== geometry.type) throw failure('OUTBOX_INVALID_ANALYSIS');
      }
      if (ledgerMissing || result.mirrorPending) {
        await patch({ state: 'creating_parcel', createDispatched: true });
        progress('กำลังบันทึกข้อมูลแปลง');
        try { result = await api.createParcel({ ...item.createPayload, clientRequestId: item.clientRequestId }, { signal }); }
        catch (error) {
          // Only this POST response can prove rejection; analysis/lookup cannot rule out an older commit.
          postDefinitivelyRejected = error.statusCode === 400 && !item.serverParcel;
          if (['OUTBOX_NETWORK_ERROR', 'NETWORK_ERROR', 'REQUEST_TIMEOUT'].includes(error.code)) throw failure('OUTBOX_CREATE_UNCONFIRMED', { retryable: true });
          throw error;
        }
        check(signal);
        const parcel = readEnvelope(result);
        if (item.serverParcel && item.serverParcel.id !== parcel.id) throw failure('OUTBOX_INVALID_RESPONSE');
        await patch({ serverParcel: parcel, mirrorPending: result.mirrorPending });
        parcelConfirmed = true;
        if (result.mirrorPending) throw failure('OUTBOX_MIRROR_PENDING', { retryable: true });
      }
      await patch({ state: 'uploading_photos' });
      if (photos.some(photo => Object.prototype.toString.call(photo.bytes) !== '[object ArrayBuffer]') &&
          await store.migrateLegacyPhotos(item.localId, item.profileUserId, options()) > 0) {
        photos = await store.getPhotos(item.localId, item.profileUserId);
      }
      check(signal);
      for (const photo of photos) {
        check(signal);
        const expected = `${item.serverParcel.parcelCode}_${photo.clientPhotoId}.webp`;
        if (photo.state === 'uploaded' && reference(photo.acknowledgedReference, expected)) continue;
        if (['uploading', 'ambiguous', 'uploaded'].includes(photo.state)) {
          await patchPhoto(photo, { state: 'ambiguous' });
          const recovered = await reconcilePhoto(item, photo, context);
          if (recovered.kind === 'confirmed') {
            await patchPhoto(photo, { state: 'uploaded', acknowledgedReference: recovered.reference });
            continue;
          }
          const now = lease.clock();
          if (!Number.isFinite(photo.lastAttemptAt) || photo.lastAttemptAt < 0 ||
              now - photo.lastAttemptAt >= UNCONFIRMED_PHOTO_GRACE_MS) {
            await patchPhoto(photo, { state: 'pending' });
          } else {
            return scheduleUnconfirmed(photo);
          }
        }
        try {
          await photo.blob.arrayBuffer();
        } catch (_) {
          check(signal);
          await patchPhoto(photo, { state: 'needs_attention', lastSafeError: 'OUTBOX_PHOTO_UNREADABLE' });
          return settle('needs_attention', 'OUTBOX_PHOTO_UNREADABLE');
        }
        check(signal);
        const prepared = { file: photo.blob, uploadFile: photo.blob, clientPhotoId: photo.clientPhotoId };
        let offlineAtStart = false;
        try {
          const image = await window.MapParcelPhotoProcessing.uploadWithRetry(prepared, item.serverParcel.id, photo.ordinal + 1, photos.length,
            () => progress('กำลังส่งรูปภาพแปลง'), { api, signal,
              beforeAttempt: async () => {
                offlineAtStart = window.navigator?.onLine === false;
                await patchPhoto(photo, { state: 'uploading', attemptCount: photo.attemptCount + 1, lastAttemptAt: lease.clock() });
              },
              validateResult: value => { if (!reference(value, expected)) throw failure('OUTBOX_PHOTO_UNCONFIRMED', { ambiguous: true }); },
            });
          check(signal);
          await patchPhoto(photo, { state: 'uploaded', acknowledgedReference: reference(image, expected) });
        } catch (error) {
          check(signal);
          if (error.code?.startsWith('OUTBOX_STORAGE') || error.code === 'OUTBOX_LEASE_LOST') throw error;
          if (error.ambiguous === true) {
            if (error.stage === 'NETWORK_NO_RESPONSE' && offlineAtStart) {
              await patchPhoto(photo, { state: 'pending' });
              throw failure('OUTBOX_NETWORK_ERROR', { retryable: true });
            }
            await patchPhoto(photo, { state: 'ambiguous' });
            return scheduleUnconfirmed(photo);
          }
          if (error.statusCode === 401) { await patchPhoto(photo, { state: 'pending' }); throw error; }
          await patchPhoto(photo, { state: 'needs_attention' });
          return settle('needs_attention', 'OUTBOX_PHOTO_FAILED');
        }
      }
      await store.complete(item.localId, item.profileUserId, options());
      check(signal);
      return { kind: 'complete', parcel: item.serverParcel, saveSummary: saveSummary() };
    } catch (error) {
      check(signal);
      if (error.code === 'OUTBOX_LEASE_LOST' || error.code?.startsWith('OUTBOX_STORAGE') || error.statusCode === 401 || error.retryable === true) throw error;
      if (error.statusCode === 410 && error.code === 'CREATE_REQUEST_PARCEL_DELETED') {
        parcelConfirmed = false;
        return settle('needs_attention', 'CREATE_REQUEST_PARCEL_DELETED');
      }
      return settle('needs_attention', 'OUTBOX_SEND_FAILED',
        postDefinitivelyRejected ? { createDefinitivelyRejected: true } : {});
    }
  }
  window.MapParcelOutboxWorker = Object.freeze({ sendItem, reconcilePhoto });
})(window);
