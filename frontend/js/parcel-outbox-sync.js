/* Durable outbox scheduling only. App startup and the network worker are injected separately. */
(function (root) {
  'use strict';
  const DELAYS = [5000, 30000, 120000, 300000];
  const TERMINAL = new Set(['needs_attention', 'awaiting_confirmation', 'completed']);
  function create(options = {}) {
    const store = options.store || root.MapParcelOutboxStore;
    const verify = options.verifyCurrentUser || (() => root.MapApi.createOutboxSession());
    const send = options.sendItem;
    if (!store || typeof send !== 'function') throw new TypeError('Outbox store and worker required');
    const clock = options.clock || Date.now, random = options.random || Math.random;
    const setTimer = options.setTimer || setTimeout, clearTimer = options.clearTimer || clearTimeout;
    let running = false, busy = false, pending = false, timer = null, active = null, session = null;
    let identityVersion = 0, paused = null, lastError = null, verificationRound = 0, verificationAt = null;
    const foreground = () => !root.document?.hidden;
    const getState = () => ({ running, userId: session?.userId || null, paused, activeId: active?.item.localId || null, lastError });
    function emit(event) { try { options.onChange?.(getState(), event); } catch (_) { /* Observer cannot break durability. */ } }
    function cancelTimer() { if (timer !== null) clearTimer(timer); timer = null; }
    function schedule(ms) { cancelTimer(); if (running && foreground() && (!paused || paused === 'network')) timer = setTimer(() => { timer = null; wake('timer'); }, Math.min(2147483647, Math.max(0, ms))); }
    function lose(job) { job.lost = true; job.controller.abort(); }
    async function identify() {
      const version = ++identityVersion;
      try {
        const next = await verify();
        if (version !== identityVersion || !running) return false;
        if (!next || typeof next.userId !== 'string' || typeof next.complete !== 'boolean' || !next.api) throw new Error('Invalid session');
        const switched = session && session.userId !== next.userId;
        if (switched) {
          if (active) lose(active);
          const appProfile = root.MapUserProfile?.getVerifiedSnapshot?.();
          if (appProfile && appProfile.userId !== next.userId) root.MapUserProfile?.reset?.();
        }
        session = next; paused = next.complete ? null : 'profile'; lastError = null;
        verificationRound = 0; verificationAt = null; emit();
        return !paused;
      } catch (error) {
        if (version !== identityVersion || !running) return false;
        if (active) lose(active);
        session = null;
        const transport = error?.retryable === true && ![400,401,403,409,410,413,415].includes(error?.statusCode);
        paused = error?.statusCode === 401 ? 'auth' : 'verification';
        if (transport) {
          if (verificationRound < DELAYS.length) {
            const jitter = Math.max(0, Math.min(1, Number(random()) || 0));
            let delay = Math.round(DELAYS[verificationRound] * (1 + .2 * jitter));
            if ([429,503].includes(error?.statusCode) && Number.isFinite(error.retryAfterMs) && error.retryAfterMs >= 0) delay = Math.max(delay,error.retryAfterMs);
            verificationRound++; verificationAt = clock()+delay; paused = 'network'; schedule(delay);
          } else paused = 'verification_attention';
        }
        lastError = 'IDENTITY_UNAVAILABLE'; emit(); return false;
      }
    }
    const workerId = () => root.crypto.randomUUID();
    const fence = job => ({ workerId: job.workerId, now: clock() });
    async function patch(job, changes) {
      if (job.lost || job.controller.signal.aborted) return false;
      try { await store.patch(job.item.localId, job.userId, changes, fence(job)); emit(); return true; }
      catch (e) { if (e?.code === 'OUTBOX_LEASE_LOST') lose(job); else {lastError='STORAGE_UNAVAILABLE'; lose(job); emit();} return false; }
    }
    function heartbeat(job) {
      job.heartbeat = setTimer(async () => {
        job.heartbeat = null;
        if (job.lost || job.controller.signal.aborted) return;
        try {
          if (!await store.renew(job.item.localId, job.userId, job.workerId, clock(), 30000)) { lose(job); return; }
          if (!job.lost && !job.controller.signal.aborted) heartbeat(job);
        } catch (_) { lose(job); }
      }, 10000);
    }
    async function failed(job, error) {
      if (job.lost || job.controller.signal.aborted) return;
      const status = error?.statusCode, code = typeof error?.code === 'string' && /^[A-Z][A-Z0-9_]{0,79}$/.test(error.code) ? error.code : 'SEND_FAILED';
      if (status === 401) { paused = 'auth'; await patch(job, { state:'waiting_auth', lastSafeError:{code:'AUTH_REQUIRED'} }); return; }
      // Only positive transport/transient classifications qualify. Never multiply an exhausted photo burst.
      const safe = ![400,403,409,410,413,415].includes(status) && error?.photoBurstExhausted !== true &&
        error?.ambiguous !== true && (error?.retryable === true || error?.code === 'NETWORK_ERROR' || error?.code === 'REQUEST_TIMEOUT');
      const round = Number.isInteger(job.item.retryRound) ? job.item.retryRound : 0;
      if (safe && round < DELAYS.length) {
        const jitter = Math.max(0, Math.min(1, Number(random()) || 0));
        let delay = Math.round(DELAYS[round] * (1 + .2 * jitter));
        if ([429,503].includes(status) && Number.isFinite(error.retryAfterMs) && error.retryAfterMs >= 0) delay = Math.max(delay,error.retryAfterMs);
        await patch(job, { state:'retry_wait', retryRound:round+1, retryAt:clock()+delay, lastSafeError:{code} });
      } else await patch(job, { state:'needs_attention', retryAt:null, lastSafeError:{code,retryable:safe} });
    }
    async function run(item, verified) {
      const id = workerId();
      if (!await store.claim(item.localId, verified.userId, id, clock(), 30000)) return false;
      const job = { item, userId:verified.userId, workerId:id, controller:new AbortController(), lost:false, heartbeat:null };
      active = job; emit(); heartbeat(job);
      try {
        if (!running || session?.userId !== verified.userId) { lose(job); return true; }
        if (!await patch(job,{ state:'validating' })) return true;
        const result = await send(item, { api:verified.api, lease:{workerId:id,clock}, signal:job.controller.signal,
          onProgress:message => { if (!job.lost && !job.controller.signal.aborted) emit({type:'progress',localId:item.localId,message}); } });
        if (!job.lost && !job.controller.signal.aborted) {
          if (!['complete','needs_attention','awaiting_confirmation'].includes(result?.kind)) await failed(job,{});
          else emit({type:'settled',localId:item.localId,result});
        }
      } catch (error) { await failed(job,error); }
      finally {
        if (job.heartbeat !== null) clearTimer(job.heartbeat);
        // Expired/replaced holder never releases another generation's lease.
        if (!job.lost) await store.release(item.localId,verified.userId,id,clock()).catch(() => {});
        if (active === job) active = null;
        emit();
      }
      return true;
    }
    async function pump() {
      if (busy) { pending = true; return; }
      busy = true;
      try {
        do {
          pending = false;
          if (!running || !foreground()) break;
          if (paused === 'network') {
            if (verificationAt > clock()) { schedule(verificationAt-clock()); break; }
            paused = null;
          }
          if (paused) break;
          if (!await identify()) break;
          if (!running || !foreground() || paused) break;
          const verified = session;
          let rows = await store.list(verified.userId);
          if (!running || session !== verified) { pending = true; continue; }
          let now = clock();
          const eligible = rows.filter(row => !TERMINAL.has(row.state) && !(row.leaseUntil > now) && !(row.retryAt > now));
          if (eligible.length) {
            if (await run(eligible[0],verified)) {pending = true;continue;}
            // Another tab may have claimed/completed after our snapshot. Read its
            // actual lease before sleeping, including terminal rows that still hold it.
            rows = await store.list(verified.userId);
            if (!running || session !== verified) { pending = true; continue; }
            now = clock();
            if (!rows.some(row => row.leaseUntil > now) && rows.some(row => !TERMINAL.has(row.state) && !(row.retryAt > now))) {
              pending = true; continue;
            }
          }
          // A terminal row's live lease also blocks other jobs for this account.
          // Wake at real retry/lease deadlines, never at a short polling interval.
          const deadlines = rows.flatMap(row => [row.leaseUntil,
            !TERMINAL.has(row.state) ? row.retryAt : null]).filter(at => at > now);
          if (deadlines.length) schedule(Math.min(...deadlines)-now);
        } while (pending);
      } catch (_) { lastError = 'STORAGE_UNAVAILABLE'; emit(); }
      finally { busy = false; emit({type:'idle'}); }
    }
    function wake(reason) {
      if (!running) return;
      cancelTimer();
      if (reason === 'reauth' || reason === 'visibilitychange' && foreground()) {
        paused = null; verificationRound = 0; verificationAt = null;
        if (active) { identify().then(() => { if (!busy) pump(); }); return; }
      }
      pump();
    }
    async function retry(localId, expectedUserId, reconcileOnly = false) {
      if (!running || active || busy || !foreground()) return false;
      if (!await identify()) return false;
      const verified = session;
      if (expectedUserId && verified.userId !== expectedUserId) return false;
      const item = await store.get(localId,verified.userId);
      if (session !== verified || !running || active) return false;
      if (!item || item.lastSafeError === 'CREATE_REQUEST_PARCEL_DELETED' || item.leaseUntil > clock() || !(reconcileOnly ? ['awaiting_confirmation','needs_attention','retry_wait','waiting_network'] : ['needs_attention','retry_wait','waiting_network','waiting_auth']).includes(item.state)) return false;
      const id = workerId();
      if (!await store.claim(localId,verified.userId,id,clock(),30000)) return false;
      try {
        if (session !== verified || !running || active) return false;
        await store.patch(localId,verified.userId,{state:'queued',...(reconcileOnly ? {} : {retryRound:0}),retryAt:null,lastSafeError:null},{workerId:id,now:clock()});
      }
      finally { await store.release(localId,verified.userId,id,clock()); }
      wake('manual'); return true;
    }
    const onOnline = () => wake('online'), onVisibility = () => wake('visibilitychange');
    function start() {
      if (running) return;
      running = true; paused = null; verificationRound = 0; verificationAt = null;
      root.addEventListener?.('online',onOnline); root.document?.addEventListener?.('visibilitychange',onVisibility);
      wake('start');
    }
    function stop() {
      running = false; ++identityVersion; cancelTimer(); if (active) lose(active);
      root.removeEventListener?.('online',onOnline); root.document?.removeEventListener?.('visibilitychange',onVisibility); emit();
    }
    return Object.freeze({start,wake,retry,reconcile:(id,user)=>retry(id,user,true),stop,getState});
  }
  root.MapParcelOutboxSync = Object.freeze({create});
})(window);
