(function (root) {
  'use strict';
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  const deleted = item => item.lastSafeError === 'CREATE_REQUEST_PARCEL_DELETED';
  const editable = item => !deleted(item) && item.state === 'needs_attention' &&
    (item.serverParcel || !item.createDispatched || item.createDefinitivelyRejected);

  function badgeView(rows, activeId) {
    const count = rows.length;
    if (activeId && rows.some(row => row.localId === activeId))
      return {text:`กำลังบันทึก ${count} แปลง`, tone:'sending'};
    if (rows.some(row => row.state === 'needs_attention'))
      return {text:`! ต้องตรวจสอบ ${count} แปลง`, tone:'attention'};
    return {text:`รอบันทึก ${count} แปลง`, tone:'waiting'};
  }

  const uploadedCount = photos => photos.filter(photo =>
    photo.state === 'uploaded' && photo.acknowledgedReference).length;

  function formatCountdown(ms) {
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    if (seconds < 60) return `${seconds} วิ`;
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} นาที`;
  }

  function statusText(item, photos, now = Date.now()) {
    if (deleted(item)) return 'หยุดส่งรายการนี้แล้ว';
    if (item.state === 'needs_attention' && item.lastSafeError === 'OUTBOX_PHOTO_UNREADABLE')
      return 'รูปในเครื่องเสีย กรุณาลบแล้วเลือกรูปใหม่';
    if (item.state === 'retry_wait' && Number.isFinite(item.retryAt) && item.retryAt > now) {
      const ambiguous = photos.some(photo => ['ambiguous', 'uploading'].includes(photo.state));
      return `${ambiguous ? 'ส่งรูปอีกครั้งใน' : 'ลองใหม่อัตโนมัติใน'} ${formatCountdown(item.retryAt - now)}`;
    }
    if (item.state === 'retry_wait' && photos.some(photo => ['ambiguous', 'uploading'].includes(photo.state)))
      return 'รอบันทึกรูป · ลองใหม่อัตโนมัติ';
    const labels = {
      queued:'รอคิวส่ง', waiting_network:'รอสัญญาณเน็ต ระบบจะส่งเองเมื่อออนไลน์',
      waiting_auth:'รอยืนยันตัวตน', validating:'กำลังตรวจสอบข้อมูล…',
      analyzing:'กำลังวิเคราะห์ขอบเขตแปลง…', creating_parcel:'กำลังบันทึกข้อมูลแปลง…',
      retry_wait:'ส่งไม่สำเร็จ จะลองใหม่อัตโนมัติ', needs_attention:'ต้องตรวจสอบข้อมูล',
      awaiting_confirmation:'รอตรวจสอบสถานะ', completed:'ส่งสำเร็จแล้ว',
    };
    if (item.state === 'uploading_photos')
      return `กำลังส่งรูปภาพ ${Math.min(uploadedCount(photos) + 1, photos.length)}/${photos.length}…`;
    return labels[item.state] || 'รอคิวส่ง';
  }

  async function editQueue(localId, {store, sync, getCurrentUser, userId}) {
    const current = () => getCurrentUser()?.userId === userId;
    if (!current() || sync.getState().activeId) return;
    const item = await store.get(localId, userId);
    if (!current() || !item || !editable(item) || item.leaseUntil > Date.now()) return;
    const photos = await store.getPhotos(localId, userId);
    if (!current() || photos.some(photo => ['ambiguous', 'uploading'].includes(photo.state))) return;
    const urls = [];
    const initial = photos.map(photo => {
      // A photo lost on the device has no Blob; it shows as broken so the user can remove it.
      const previewUrl = photo.blob ? URL.createObjectURL(photo.blob) : '';
      if (previewUrl) urls.push(previewUrl);
      return {...photo, file:photo.blob, previewUrl};
    });
    let selected = [];
    try {
      await root.MapUi.promptParcelName({
        title:'ตรวจสอบข้อมูลในเครื่อง', confirmText:'บันทึกข้อมูลในเครื่อง', allowPhotos:true,
        initialValue:item.serverParcel?.parcelName || item.createPayload.parcelName || '',
        initialDetails:{...item.createPayload, photos:initial},
        metadataReadonly:!!item.serverParcel,
        canRemovePhoto:photo => photo.state !== 'uploaded' && !photo.acknowledgedReference,
        onLocalSave:async details => {
          if (!current() || sync.getState().activeId) throw Error('บัญชีเปลี่ยนหรือรายการกำลังส่ง กรุณาเปิดใหม่');
          const next = [];
          selected = [...details.photos];
          for (const photo of selected) {
            if (initial.some(old => old.clientPhotoId === photo.clientPhotoId)) {
              next.push({clientPhotoId:photo.clientPhotoId});
            } else {
              next.push({clientPhotoId:photo.clientPhotoId,
                blob:await root.MapParcelPhotoProcessing.prepareFile(photo.file)});
            }
          }
          if (!current()) throw Error('บัญชีผู้ใช้เปลี่ยนแล้ว กรุณาเปิดใหม่');
          const changes = {photos:next};
          if (!item.serverParcel) {
            const {name, photos:ignored, ...metadata} = details;
            changes.createPayload = {...item.createPayload, ...metadata, parcelName:name};
          }
          await store.repair(localId, userId, changes,
            {expectedUpdatedAt:item.updatedAt, isCurrentUser:current});
          sync.wake('repair');
        },
      });
    } finally {
      urls.forEach(url => URL.revokeObjectURL(url));
      selected.filter(photo => !initial.includes(photo)).forEach(photo => {
        if (photo.previewUrl) URL.revokeObjectURL(photo.previewUrl);
      });
    }
  }

  function mount({map, store, sync, getCurrentUser, onEditQueue,
    subscribe = root.MapParcelOutboxActions?.onChange}) {
    let dead = false, generation = 0, actor = null, open = false;
    let countdownInterval = null, countdownRows = [];
    let previousIds = new Set(), completedIds = new Set(), successTimer = null, successCount = 0;
    const menu = document.querySelector('.parcel-menu-toggle');
    if (!menu) throw Error('Parcel menu required');
    const badge = el('button', 'parcel-outbox-badge');
    badge.type = 'button';
    badge.hidden = true;
    badge.setAttribute('aria-expanded', 'false');
    menu.after(badge);
    const backdrop = el('div', 'parcel-outbox-backdrop');
    backdrop.hidden = true;
    const sheet = el('section', 'parcel-outbox-sheet');
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', 'รายการรอบันทึก');
    const title = el('h2', null, 'รายการรอบันทึก');
    const close = el('button', 'parcel-outbox-close panel-close panel-icon-action panel-close-icon');
    close.setAttribute('aria-label', 'ปิดรายการรอบันทึก');
    close.title = 'ปิดรายการรอบันทึก';
    close.append(root.MapUiIcons.create('close'));
    close.type = 'button';
    const cards = el('div', 'parcel-outbox-cards');
    const notice = el('p', 'parcel-outbox-notice');
    notice.setAttribute('role', 'status');
    sheet.append(title, close, notice, cards);
    backdrop.append(sheet);
    document.body.append(backdrop);
    const outlines = root.L.layerGroup().addTo(map);
    const current = user => !dead && getCurrentUser()?.userId === user;

    function clearCountdown() {
      if (countdownInterval !== null) clearInterval(countdownInterval);
      countdownInterval = null;
    }

    function startCountdown() {
      if (!open || dead || countdownInterval !== null || !countdownRows.some(row => row.retryAt > Date.now())) return;
      const user = actor;
      countdownInterval = setInterval(() => {
        if (!open || !current(user)) { clearCountdown(); return; }
        const now = Date.now();
        if (countdownRows.some(row => row.retryAt <= now)) {
          clearCountdown();
          countdownRows = [];
          void render();
          return;
        }
        for (const row of countdownRows) row.node.textContent = statusText(row.item, row.photos, now);
      }, 1000);
    }

    function show(value) {
      open = value;
      backdrop.hidden = !value;
      if (!value) clearCountdown();
      badge.setAttribute('aria-expanded', String(value));
      if (value) close.focus(); else badge.focus();
    }
    const openSheet = () => { show(true); render(); };
    const closeSheet = () => show(false);
    const onKey = event => { if (event.key === 'Escape' && open) show(false); };
    badge.addEventListener('click', openSheet);
    close.addEventListener('click', closeSheet);
    document.addEventListener('keydown', onKey);

    async function action(item, user, kind) {
      if (!current(user) || sync.getState().activeId) return;
      try {
        const latest = await store.get(item.localId, user);
        if (!current(user) || !latest || deleted(latest)) return;
        if (kind === 'edit') {
          await (onEditQueue ? onEditQueue(item.localId) :
            editQueue(item.localId, {store, sync, getCurrentUser, userId:user}));
        } else if (kind === 'auth') {
          await root.MapLiffMode.initialize();
          if (!current(user)) return;
          await root.MapUserProfile.ensure();
          if (!current(user)) return;
          sync.wake('reauth');
        } else if (kind === 'reconcile') {
          await sync.reconcile(item.localId, user);
        } else {
          await sync.retry(item.localId, user);
        }
      } catch (_) {
        if (current(user)) notice.textContent = 'ดำเนินการไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่';
      }
      if (current(user)) render();
    }

    async function render() {
      clearCountdown();
      countdownRows = [];
      const version = ++generation, user = getCurrentUser()?.userId;
      if (actor !== user) {
        actor = user;
        cards.replaceChildren();
        outlines.clearLayers();
        badge.hidden = true;
        notice.textContent = '';
        previousIds.clear();
        completedIds.clear();
        if (successTimer !== null) clearTimeout(successTimer);
        successTimer = null;
        successCount = 0;
      }
      if (!user || dead) return;
      try {
        const rows = (await store.list(user)).filter(row =>
          row.profileUserId === user && row.state !== 'completed');
        const data = [];
        for (const item of rows) {
          const photos = await store.getPhotos(item.localId, user);
          data.push({item, photos});
        }
        // An old account's delayed read must never repaint after a known switch.
        if (version !== generation || !current(user)) return;
        cards.replaceChildren();
        outlines.clearLayers();
        const nextIds = new Set(rows.map(row => row.localId));
        const finished = [...completedIds].filter(id => previousIds.has(id) && !nextIds.has(id));
        if (finished.length) {
          successCount = finished.length;
          finished.forEach(id => completedIds.delete(id));
          if (successTimer !== null) clearTimeout(successTimer);
          successTimer = setTimeout(() => { successCount = 0; successTimer = null; render(); }, 4000);
        }
        previousIds = nextIds;
        const view = successCount ? {text:`✓ ส่งสำเร็จ ${successCount} แปลง`, tone:'success'}
          : badgeView(rows, sync.getState().activeId);
        badge.hidden = !rows.length && !successCount;
        if (view.tone === 'sending') {
          const spinner = el('span', 'parcel-outbox-spinner');
          spinner.setAttribute('aria-hidden', 'true');
          badge.replaceChildren(spinner, document.createTextNode(view.text));
        } else {
          badge.textContent = view.text;
        }
        badge.dataset.tone = view.tone;
        data.forEach(({item, photos}, index) => {
          if (!item.serverParcel && item.createPayload.geometry) {
            root.L.geoJSON(item.createPayload.geometry, {interactive:false,
              style:{color:'#d97706', weight:3, dashArray:'7 5', fillOpacity:.08,
                className:'parcel-outbox-pending'}}).addTo(outlines);
          }
          const card = el('article', 'parcel-outbox-card');
          card.dataset.localId = item.localId;
          const head = el('div', 'parcel-outbox-card-head');
          head.append(el('h3', null, item.serverParcel?.parcelName ||
            item.createPayload.parcelName || `แปลงรอบันทึก ${index + 1}`));
          const savedText = deleted(item) ? 'แปลงนี้ถูกลบแล้ว หยุดส่ง ข้อมูลและรูปภาพยังเก็บไว้ในเครื่อง' : item.serverParcel ?
            `${item.serverParcel.parcelCode} · ขอบเขตบันทึกแล้ว ✓` :
            item.createDispatched ? 'บันทึกไว้ในเครื่องแล้ว กำลังตรวจสอบผลการส่ง' : 'บันทึกไว้ในเครื่องแล้ว';
          const meta = el('p', 'parcel-outbox-meta', savedText);
          const succeeded = uploadedCount(photos);
          const progressRow = el('div', 'parcel-outbox-progress-row');
          progressRow.append(el('span', 'parcel-outbox-photo-count', photos.length ? `รูป ${succeeded}/${photos.length}` : 'ไม่มีรูปภาพ'));
          if (photos.length) {
            const progress = el('progress', 'parcel-outbox-progress');
            progress.max = photos.length;
            progress.value = succeeded;
            progress.setAttribute('aria-label', 'ความคืบหน้าการส่งรูปภาพ');
            progressRow.append(progress);
          }
          const active = item.localId === sync.getState().activeId;
          if (active) card.classList.add('is-active');
          const status = el('p', 'parcel-outbox-status');
          if (active) {
            const spinner = el('span', 'parcel-outbox-spinner');
            spinner.setAttribute('aria-hidden', 'true');
            status.append(spinner);
          }
          const now = Date.now();
          const statusNode = document.createTextNode(statusText(item, photos, active ? Infinity : now));
          status.append(statusNode);
          if (!active && item.state === 'retry_wait' && Number.isFinite(item.retryAt) && item.retryAt > now)
            countdownRows.push({node:statusNode, item, photos, retryAt:item.retryAt});
          progressRow.append(status);
          card.append(head, meta, progressRow);
          if (active) { cards.append(card); return; }
          if (deleted(item)) { cards.append(card); return; }
          const syncState = sync.getState();
          const busy = !!syncState.activeId || item.leaseUntil > Date.now();
          const actionButtons = [];
          const add = (text, kind) => {
            const button = el('button', null, text);
            button.type = 'button';
            button.disabled = busy;
            button.addEventListener('click', () => action(item, user, kind));
            actionButtons.push(button);
          };
          const ambiguous = photos.some(photo => ['ambiguous', 'uploading'].includes(photo.state));
          const unknownCreate = item.createDispatched && !item.serverParcel && !item.createDefinitivelyRejected;
          if (item.state === 'waiting_auth' || ['auth', 'profile'].includes(syncState.paused)) {
            add('ยืนยันตัวตน', 'auth');
          } else if (item.state === 'awaiting_confirmation' || ambiguous || unknownCreate) {
            add('ตรวจสอบสถานะ', 'reconcile');
          } else if (editable(item)) {
            add('ตรวจสอบข้อมูล', 'edit');
          }
          const safeRetry = ['retry_wait', 'waiting_network'].includes(item.state) ||
            item.state === 'needs_attention' && item.lastSafeError?.retryable === true;
          if (!ambiguous && !unknownCreate && safeRetry) add('ลองส่งอีกครั้ง', 'retry');
          if (actionButtons.length === 1) head.append(actionButtons[0]);
          else if (actionButtons.length > 1) {
            const actions = el('div', 'parcel-outbox-actions');
            actions.append(...actionButtons);
            card.append(actions);
          }
          cards.append(card);
        });
        startCountdown();
      } catch (_) {
        if (version === generation && current(user)) notice.textContent = 'อ่านคิวในเครื่องไม่ได้ กรุณาลองใหม่';
      }
    }
    const onHint = () => render();
    root.addEventListener('online', onHint);
    document.addEventListener('visibilitychange', onHint);
    const unsubscribe = subscribe?.((state, event) => {
      if (event?.type === 'settled' && event.result?.kind === 'complete' &&
          previousIds.has(event.localId)) {
        completedIds.add(event.localId);
        if (open) {
          const name = event.result.parcel?.parcelName || 'แปลง';
          notice.textContent = `ส่ง ${name} สำเร็จแล้ว`;
        }
      }
      render();
    });
    function destroy() {
      if (dead) return;
      dead = true;
      clearCountdown();
      if (successTimer !== null) clearTimeout(successTimer);
      ++generation;
      unsubscribe?.();
      root.removeEventListener('online', onHint);
      document.removeEventListener('visibilitychange', onHint);
      document.removeEventListener('keydown', onKey);
      badge.removeEventListener('click', openSheet);
      close.removeEventListener('click', closeSheet);
      outlines.clearLayers();
      map.removeLayer(outlines);
      badge.remove();
      backdrop.remove();
    }
    render();
    return Object.freeze({render, destroy});
  }
  root.MapParcelOutboxUi = Object.freeze({mount, badgeView, statusText, formatCountdown});
})(window);
