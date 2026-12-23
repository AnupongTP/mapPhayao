// Loads and saves planting plans, field work and planning settings through /api/planning.
// Memory changes only after the server has answered, so the screen never shows unsaved data as saved.
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && root.document) {
    root.ProtoStore = { ...api, ...api.createStore({
      apiBaseUrl: () => root.AppConfig.apiBaseUrl,
      getToken: () => root.MapLiffMode.getCurrentIdToken(),
      fetch: (...args) => root.fetch(...args),
    }) };
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const TIMEOUT_MS = 20000;
  const clone = (value) => (value == null ? value : JSON.parse(JSON.stringify(value)));

  // The database keeps JSON keys in its own order, so compare by content only.
  const canonical = (value) => {
    if (Array.isArray(value)) return `[${value.map(canonical).join()}]`;
    if (value && typeof value === "object") {
      return `{${Object.keys(value).sort().filter((key) => value[key] !== undefined).map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join()}}`;
    }
    return JSON.stringify(value ?? null);
  };

  function toTabActivity(row) {
    const { cycleId, costBaht, ...activity } = row;
    return costBaht == null ? activity : { ...activity, costBaht: Number(costBaht) };
  }

  function toTabCycle(row) {
    const hasPlan = Boolean(row.planADate || row.planBDate);
    return {
      id: row.id, version: row.version, status: row.status, crop: row.cropType, varietyName: row.varietyName || "",
      calcVariety: row.calcVariety ?? null, method: row.method || "",
      plan: hasPlan ? { crop: row.cropType, variety: row.calcVariety ?? null, method: row.method || "",
        A: row.planADate ?? null, B: row.planBDate ?? null, selected: row.selectedPlan ?? null } : null,
      plantedDate: row.plantedDate ?? null, plantedDateSource: row.plantedDateSource ?? null,
      harvestDate: row.expectedHarvestDate ?? null, estimate: clone(row.estimate ?? null), harvest: clone(row.harvest ?? null),
      water: clone(row.water ?? null), alerts: clone(row.alerts || {}), activities: (row.activities || []).map(toTabActivity),
      completedAt: row.harvest?.recordedAt || null, createdAt: row.createdAt, updatedAt: row.updatedAt,
    };
  }

  function toRow(cycle) {
    const plan = cycle.plan;
    return {
      status: cycle.status, cropType: plan ? plan.crop : cycle.crop, varietyName: cycle.varietyName || "",
      calcVariety: (plan ? plan.variety : cycle.calcVariety) ?? null, method: (plan ? plan.method : cycle.method) || "",
      planADate: plan?.A ?? null, planBDate: plan?.B ?? null, selectedPlan: plan?.selected ?? null,
      plantedDate: cycle.plantedDate ?? null, plantedDateSource: cycle.plantedDateSource ?? null,
      expectedHarvestDate: cycle.harvestDate ?? null, estimate: cycle.estimate ?? null, harvest: cycle.harvest ?? null,
      water: cycle.water ?? null, alerts: cycle.alerts || {}, version: cycle.version || 0,
    };
  }

  function createStore({ apiBaseUrl, getToken, fetch }) {
    let epoch = 0;
    let status = "idle";
    let open = new Map();
    let closed = new Map();
    let extras = { settings: {}, survey: {}, surveySubmittedAt: null, contact: {} };
    let queues = new Map();

    const fail = (values) => Object.assign(new Error(values.message || "planning request failed"), values);
    const checkUser = (started) => { if (started !== epoch) throw fail({ stale: true }); };

    async function request(path, method, body, started = epoch) {
      checkUser(started);
      const token = await getToken();
      checkUser(started);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const base = typeof apiBaseUrl === "function" ? apiBaseUrl() : apiBaseUrl;
        const response = await fetch(`${base}/planning${path}`, {
          method, signal: controller.signal, cache: "no-store",
          headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
        const payload = await response.json().catch(() => null);
        checkUser(started);
        if (!response.ok || !payload) throw fail({ statusCode: response.status, message: payload?.error });
        return payload;
      } finally {
        clearTimeout(timer);
      }
    }

    function reset() {
      epoch += 1;
      status = "idle";
      open = new Map();
      closed = new Map();
      queues = new Map();
      extras = { settings: {}, survey: {}, surveySubmittedAt: null, contact: {} };
    }

    async function load() {
      const started = epoch;
      if (status !== "ready") status = "loading";
      try {
        const data = await request("", "GET", undefined, started);
        open = new Map();
        closed = new Map();
        for (const row of data.cycles || []) {
          if (row.status === "closed") closed.set(row.parcelId, [...(closed.get(row.parcelId) || []), toTabCycle(row)]);
          else open.set(row.parcelId, toTabCycle(row));
        }
        extras = { settings: data.settings || {}, survey: data.survey || {}, surveySubmittedAt: data.surveySubmittedAt || null, contact: data.contact || {}, lineAlerts: data.lineAlerts === true };
        status = "ready";
      } catch (error) {
        if (started !== epoch) return status;
        status = [404, 503].includes(error.statusCode) ? "unavailable" : "failed";
      }
      return status;
    }

    // One request at a time per parcel, each built on the answer of the one before it.
    function enqueue(parcelId, work) {
      const started = epoch;
      const next = (queues.get(parcelId) || Promise.resolve()).catch(() => {}).then(() => { checkUser(started); return work(started); });
      queues.set(parcelId, next);
      return next;
    }

    async function onConflict(error, started) {
      if (error.statusCode !== 409) throw error;
      await load();
      checkUser(started);
      return fail({ conflict: true, statusCode: 409, message: error.message });
    }

    function saveCycle(parcelId, next) {
      return enqueue(parcelId, async (started) => {
        const latest = open.get(parcelId) || null;
        const wanted = { ...toRow(typeof next === "function" ? next(clone(latest)) : next), version: latest?.version || 0 };
        try {
          const { cycle } = await request(`/parcels/${encodeURIComponent(parcelId)}/cycle`, "PUT", wanted, started);
          open.set(parcelId, toTabCycle(cycle));
        } catch (error) {
          const conflict = await onConflict(error, started);
          // The answer to an earlier try may have been lost: the saved data is then already what was asked for.
          const saved = open.get(parcelId);
          if (!saved || canonical({ ...toRow(saved), version: 0 }) !== canonical({ ...wanted, version: 0 })) throw conflict;
        }
        return clone(open.get(parcelId));
      });
    }

    function closeCycle(parcelId) {
      return enqueue(parcelId, async (started) => {
        const latest = open.get(parcelId);
        if (!latest) throw fail({ statusCode: 404 });
        try {
          const data = await request(`/parcels/${encodeURIComponent(parcelId)}/cycle/close`, "POST", { version: latest.version }, started);
          closed.set(parcelId, [toTabCycle(data.closed), ...(closed.get(parcelId) || [])]);
          open.set(parcelId, toTabCycle(data.cycle));
        } catch (error) {
          throw await onConflict(error, started);
        }
        return clone(open.get(parcelId));
      });
    }

    function saveActivity(parcelId, activity) {
      return enqueue(parcelId, async (started) => {
        const cycle = open.get(parcelId);
        if (!cycle) throw fail({ statusCode: 404 });
        const body = { cycleId: cycle.id, date: activity.date, type: activity.type, note: activity.note || "", costBaht: activity.costBaht ?? null };
        let data;
        try { data = await request(`/activities/${encodeURIComponent(activity.id)}`, "PUT", body, started); }
        catch (error) { throw await onConflict(error, started); }
        cycle.activities = [toTabActivity(data.activity), ...cycle.activities.filter((item) => item.id !== activity.id)];
        return clone(cycle);
      });
    }

    function deleteActivity(parcelId, id) {
      return enqueue(parcelId, async (started) => {
        try { await request(`/activities/${encodeURIComponent(id)}`, "DELETE", undefined, started); }
        // Already gone: an earlier try worked but its reply was lost, or another phone deleted it.
        catch (error) { if (error.statusCode !== 404) throw error; checkUser(started); }
        const cycle = open.get(parcelId);
        if (cycle) cycle.activities = cycle.activities.filter((item) => item.id !== id);
      });
    }

    const saveExtra = (path, body, read) => enqueue(path, async (started) => {
      extras = { ...extras, ...read(await request(path, "PUT", body, started)) };
    });

    return {
      load, reset, saveCycle, closeCycle, saveActivity, deleteActivity,
      saveSettings: (settings) => saveExtra("/settings", settings, (data) => ({ settings: data.settings })),
      saveSurvey: (answers) => saveExtra("/survey", answers, (data) => ({ survey: data.survey, surveySubmittedAt: data.surveySubmittedAt })),
      saveContact: (contact) => saveExtra("/contact", contact, (data) => ({ contact: data.contact })),
      cycleFor: (parcelId) => clone(open.get(parcelId) || null),
      historyFor: (parcelId) => clone(closed.get(parcelId) || []),
      getStatus: () => status,
      getExtras: () => clone(extras),
    };
  }

  return { createStore, toTabCycle, toRow };
});
