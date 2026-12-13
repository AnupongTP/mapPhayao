/* Save receipts stay in memory; only immutable business snapshots and prepared Blobs enter IDB. */
(function (root) {
  'use strict';
  let sync = null;
  const receipts = new Map(), listeners = new Set(), inflight = new WeakMap();
  function finish(id, result) {
    const receipt = receipts.get(id);
    if (receipt && !receipt.committed) { receipt.pendingResult = result; return; }
    if (receipt) { receipts.delete(id); receipt.resolve(result); }
  }
  function getSync() {
    if (!sync) sync = root.MapParcelOutboxSync.create({
      store: root.MapParcelOutboxStore,
      sendItem: (...args) => root.MapParcelOutboxWorker.sendItem(...args),
      onChange(state, event) {
        if (event?.type === 'progress') receipts.get(event.localId)?.onProgress?.(event.message);
        if (event?.type === 'settled') finish(event.localId, event.result);
        for (const [id, receipt] of receipts) {
          if (!receipt.committed) continue;
          if (state.paused || state.lastError || state.activeId && state.activeId !== id) finish(id, {kind:'local'});
          else if (!state.activeId) root.MapParcelOutboxStore.get(id,receipt.userId).then(item => {
            // A read started before our worker claim may finish later. Its idle
            // snapshot must never override a now-active same-tab save summary.
            if (receipts.get(id) !== receipt || getSync().getState().activeId === id) return;
            if ((!item && event?.type === 'idle') || item?.leaseOwner && item.leaseUntil > Date.now() ||
              item && ['retry_wait','waiting_auth','waiting_network','needs_attention','awaiting_confirmation'].includes(item.state)) finish(id,{kind:'local'});
          }).catch(() => finish(id,{kind:'local'}));
        }
        listeners.forEach(listener => { try {listener(state,event);} catch (_) {} });
      },
    });
    return sync;
  }
  function checkOwner(userId) {
    if (!userId) throw new Error('กรุณาเริ่มใช้งานออนไลน์และยืนยันข้อมูลผู้ใช้ก่อนบันทึกในเครื่อง');
    const profile = root.MapUserProfile?.getVerifiedSnapshot?.();
    const known = getSync().getState().userId;
    if (profile && profile.userId !== userId || known && known !== userId) {
      throw new Error('บัญชีผู้ใช้เปลี่ยนแล้ว กรุณากลับเข้าบัญชีเดิมก่อนบันทึกร่างนี้');
    }
  }
  function enqueueDraft(parcel, options = {}) {
    if (inflight.has(parcel)) return inflight.get(parcel);
    const work = enqueue(parcel,options).finally(() => inflight.delete(parcel));
    inflight.set(parcel,work); return work;
  }
  async function enqueue(parcel,{profileUserId,onProgress} = {}) {
    checkOwner(profileUserId);
    parcel.outboxLocalId ||= root.crypto.randomUUID();
    parcel.clientRequestId ||= root.crypto.randomUUID();
    const localId = parcel.outboxLocalId, clientRequestId = parcel.clientRequestId;
    const createPayload = root.MapParcelState.captureOfflineSnapshot(parcel);
    const photoSnapshot = (parcel.photos || []).map(photo => ({clientPhotoId:photo.clientPhotoId,file:photo.uploadFile || photo.file}));
    if (photoSnapshot.length > 5) throw new Error('แนบรูปภาพได้สูงสุด 5 รูป');
    const coordinator = getSync(), before = coordinator.getState();
    const prior = await root.MapParcelOutboxStore.list(profileUserId);
    const localOnly = root.navigator?.onLine === false || Boolean(before.paused || before.activeId) || prior.length > 0;
    let resolve;
    const completion = new Promise(done => {resolve=done;});
    const receipt = {resolve,userId:profileUserId,onProgress,committed:false};
    receipts.set(localId,receipt);
    try {
      const photos = [];
      for (const photo of photoSnapshot) photos.push({clientPhotoId:photo.clientPhotoId,blob:await root.MapParcelPhotoProcessing.prepareFile(photo.file)});
      checkOwner(profileUserId);
      onProgress?.('กำลังเก็บข้อมูลและรูปภาพไว้ในเครื่อง...');
      await root.MapParcelOutboxStore.enqueue({localId,clientRequestId,profileUserId,createPayload,photos});
      receipt.committed = true;
      if (receipt.pendingResult) finish(localId,receipt.pendingResult);
      else if (localOnly) finish(localId,{kind:'local'});
      coordinator.start(); coordinator.wake('enqueue');
      return {localId,clientRequestId,photoCount:photos.length,completion};
    } catch (error) {
      receipts.delete(localId);
      throw new Error(error?.code?.startsWith('OUTBOX_') ? error.message : 'เก็บข้อมูลในเครื่องไม่สำเร็จ ข้อมูลร่างและรูปภาพยังอยู่ กรุณาลองใหม่');
    }
  }
  root.MapParcelOutboxActions = Object.freeze({enqueueDraft,getSync,
    start: () => getSync().start(),
    onChange(listener) {listeners.add(listener);return () => listeners.delete(listener);},
  });
})(window);
