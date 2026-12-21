(function (root, factory) {
  "use strict";
  const sourceData = root?.ProtoData || (typeof module !== "undefined" && module.exports ? require("./prototype-data.js") : null);
  const api = factory(sourceData);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.ProtoLogic = api;
})(typeof window !== "undefined" ? window : globalThis, function (defaultData) {
  "use strict";

  const STORAGE_KEY = "farmtech.prototype.v2";
  const RULE_VERSION = "v0.1";
  const DAY_MS = 86400000;

  function asDate(value) {
    if (value instanceof Date) return new Date(value.getFullYear(), value.getMonth(), value.getDate());
    if (typeof value === "string") {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
      if (match) return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    }
    const parsed = new Date(value);
    return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  }

  function dateIso(value) {
    const date = asDate(value);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }

  function thaiShortDate(value) {
    if (value === null || value === undefined || value === "") return "—";
    if (!(value instanceof Date) && typeof value !== "string") return "—";
    const date = asDate(value);
    if (!Number.isFinite(date.getTime()) || (typeof value === "string" && dateIso(date) !== value)) return "—";
    return date.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" });
  }

  function addDays(value, days) {
    const result = asDate(value);
    result.setDate(result.getDate() + days);
    return result;
  }

  function dayNumber(value) {
    const date = asDate(value);
    return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);
  }

  function isPrototypeHost(hostname) {
    return ["dev--mapphayaoliff.netlify.app", "localhost", "127.0.0.1"].includes(String(hostname || "").toLowerCase());
  }

  function defaultPlanStarts(today) {
    const current = asDate(today);
    const seasonYear = current.getMonth() + 1 < 6 || (current.getMonth() + 1 === 6 && current.getDate() <= 15)
      ? current.getFullYear() : current.getFullYear() + 1;
    return { A: new Date(seasonYear, 5, 15), B: new Date(seasonYear, 6, 1) };
  }

  function seasonLabel(crop, plantDate) {
    const plant = asDate(plantDate);
    const month = plant.getMonth() + 1;
    const year = plant.getFullYear() + (month >= 11 ? 1 : 0) + 543;
    if (crop === "maize") return `ฤดู${month >= 5 && month <= 10 ? "ฝน" : "แล้ง"} ${year}`;
    return `${month >= 5 && month <= 10 ? "นาปี" : "นาปรัง"} ${year}`;
  }

  function computeStages(varietyId, plantDate, data) {
    const source = data || defaultData;
    const variety = source?.varieties?.[varietyId];
    if (!variety) throw new Error(`Unknown demo variety: ${varietyId}`);
    const planted = asDate(plantDate);
    let flowerStart;
    let flowerEnd;
    let harvest;
    let warning = null;
    if (variety.type === "photoperiod") {
      flowerStart = new Date(planted.getFullYear(), 9, 20);
      flowerEnd = new Date(planted.getFullYear(), 9, 31);
      harvest = addDays(flowerEnd, 30);
      if (planted > new Date(planted.getFullYear(), 7, 15)) warning = "ปลูกช้าเกินไปสำหรับพันธุ์ไวแสง";
    } else {
      flowerStart = addDays(planted, variety.flowerDays);
      flowerEnd = addDays(flowerStart, 7);
      harvest = addDays(planted, variety.harvestDays);
    }
    return { flowerStart, flowerEnd, harvest, warning };
  }

  function currentStage(status, stages, plantDate, today) {
    if (status === "planning" || status === "planned") return 0;
    if (status === "harvested") return 4;
    if (status !== "planted") return 0;
    const now = asDate(today);
    const planted = asDate(plantDate);
    if (now < addDays(planted, 14)) return 1;
    if (now < asDate(stages.flowerStart)) return 2;
    if (now <= asDate(stages.flowerEnd)) return 3;
    return 4;
  }

  function riskOverlap(window, riskWindows) {
    const start = asDate(window.start);
    const end = asDate(window.end);
    for (const risk of riskWindows || []) {
      let riskStart = new Date(start.getFullYear(), risk.from.m - 1, risk.from.d);
      let riskEnd = new Date(start.getFullYear(), risk.to.m - 1, risk.to.d);
      if (riskEnd < riskStart) riskEnd = new Date(start.getFullYear() + 1, risk.to.m - 1, risk.to.d);
      if (end >= riskStart && start <= riskEnd) return { ...risk, start: riskStart, end: riskEnd };
    }
    return null;
  }

  function monthSegments(startValue, endValue) {
    const start = asDate(startValue);
    const end = asDate(endValue);
    if (end < start) return [];
    const segments = [];
    let cursor = start;
    while (cursor <= end) {
      const nextMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
      const segmentEnd = nextMonth > end ? end : addDays(nextMonth, -1);
      segments.push({
        year: cursor.getFullYear(),
        month: cursor.getMonth() + 1,
        days: dayNumber(segmentEnd) - dayNumber(cursor) + 1,
      });
      cursor = addDays(segmentEnd, 1);
    }
    return segments;
  }

  function monthsInWindow(window) {
    const start = asDate(window.start);
    const end = asDate(window.end);
    const months = new Set();
    const cursor = new Date(start.getFullYear(), start.getMonth(), 1);
    while (cursor <= end) {
      months.add(cursor.getMonth() + 1);
      cursor.setMonth(cursor.getMonth() + 1);
    }
    return [...months];
  }

  function waterCoverage(water = {}, window) {
    if (!water.confirmed || water.access == null || water.access === "unsure") return "unknown";
    if (water.access === "no") return "none";
    if (water.access !== "yes") return "unknown";
    if (!Number.isInteger(water.fromMonth) || !Number.isInteger(water.toMonth)) return "none";
    const covered = (month) => water.fromMonth <= water.toMonth
      ? month >= water.fromMonth && month <= water.toMonth
      : month >= water.fromMonth || month <= water.toMonth;
    return monthsInWindow(window).every(covered) ? "enough" : "none";
  }

  const HISTORY_FIRST_YEAR = 2016;
  const HISTORY_LAST_YEAR = 2025;
  const RISK_YEARS_THRESHOLD = 3;

  function dayKey(date) {
    return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;
  }

  function rainOn(dailyMap, date) {
    const value = Number(dailyMap?.[dayKey(date)]);
    return Number.isFinite(value) && value >= 0 ? value : null;
  }

  function completeYears(dailyMap) {
    const years = [];
    if (!dailyMap || typeof dailyMap !== "object") return years;
    for (let year = HISTORY_FIRST_YEAR; year <= HISTORY_LAST_YEAR; year += 1) {
      let complete = true;
      for (let day = new Date(year, 5, 1); day <= new Date(year, 11, 31); day = addDays(day, 1)) {
        if (rainOn(dailyMap, day) === null) { complete = false; break; }
      }
      if (complete) years.push(year);
    }
    return years;
  }

  function rainEndDate(dailyMap, year) {
    const lastStart = addDays(new Date(year, 11, 31), -19);
    for (let start = new Date(year, 8, 1); start <= lastStart; start = addDays(start, 1)) {
      let total = 0;
      let missing = false;
      for (let offset = 0; offset < 20; offset += 1) {
        const value = rainOn(dailyMap, addDays(start, offset));
        if (value === null) { missing = true; break; }
        total += value;
      }
      if (!missing && total < 10) return start;
    }
    return null;
  }

  function projectToYear(value, planYear, year) {
    const date = asDate(value);
    return new Date(year + (date.getFullYear() - planYear), date.getMonth(), date.getDate());
  }

  function longestDryRun(dailyMap, from, to) {
    let longest = 0;
    let run = 0;
    for (let day = asDate(from); day <= to; day = addDays(day, 1)) {
      const value = rainOn(dailyMap, day);
      if (value !== null && value < 1) {
        run += 1;
        longest = Math.max(longest, run);
      } else {
        run = 0;
      }
    }
    return longest;
  }

  function riskYearsFromHistory(dailyMap, stages, riskWindows, plantDate) {
    const years = completeYears(dailyMap);
    const planted = asDate(plantDate || addDays(stages.flowerStart, -90));
    const planYear = planted.getFullYear();
    return (riskWindows || []).map((risk) => {
      let count = 0;
      for (const year of years) {
        if (risk.id === "rain-end") {
          const end = rainEndDate(dailyMap, year);
          if (end && end <= projectToYear(stages.flowerEnd, planYear, year)) count += 1;
        } else if (risk.id === "dry-spell") {
          const plant = projectToYear(planted, planYear, year);
          const flower = projectToYear(stages.flowerStart, planYear, year);
          const from = plant > new Date(year, 5, 1) ? plant : new Date(year, 5, 1);
          const to = flower < new Date(year, 7, 31) ? flower : new Date(year, 7, 31);
          if (from <= to && longestDryRun(dailyMap, from, to) >= 10) count += 1;
        }
      }
      return { id: risk.id, label: risk.label, years: count, totalYears: years.length };
    });
  }

  function historyOverlap(dailyMap, stages, riskWindows, plantDate) {
    if (completeYears(dailyMap).length < 5) return undefined;
    const counts = riskYearsFromHistory(dailyMap, stages, riskWindows, plantDate);
    const hit = counts.filter((item) => item.years >= RISK_YEARS_THRESHOLD).sort((x, y) => y.years - x.years)[0];
    if (!hit) return null;
    const band = riskOverlap({ start: new Date(asDate(plantDate).getFullYear(), 0, 1), end: new Date(asDate(plantDate).getFullYear(), 11, 31) },
      (riskWindows || []).filter((risk) => risk.id === hit.id));
    return { ...hit, start: band?.start || null, end: band?.end || null, fromHistory: true };
  }

  function normalRain(dailyMap, startDate, days) {
    const years = completeYears(dailyMap);
    if (!years.length) return null;
    const start = asDate(startDate);
    let sum = 0;
    let counted = 0;
    for (const year of years) {
      let total = 0;
      let missing = false;
      for (let offset = 0; offset < days; offset += 1) {
        const value = rainOn(dailyMap, addDays(new Date(year, start.getMonth(), start.getDate()), offset));
        if (value === null) { missing = true; break; }
        total += value;
      }
      if (!missing) { sum += total; counted += 1; }
    }
    return counted ? sum / counted : null;
  }

  function forecastAlert(forecastDays, normal, cycle) {
    if (!cycle || cycle.status !== "planted" || !Array.isArray(forecastDays) || !forecastDays.length) return null;
    if (!Number.isFinite(normal) || normal < 10) return null;
    const total = forecastDays.reduce((sum, day) => sum + (Number(day.mm) || 0), 0);
    if (!(total < normal * 0.5)) return null;
    return {
      id: "A2", title: "ฝนน้อยกว่าปกติ 7 วันข้างหน้า", period: "อีก 7 วัน",
      reason: `ฝนน้อยกว่าปกติ 7 วันข้างหน้า · คาด ${Math.round(total)} มม. (ปกติ ${Math.round(normal)} มม.)`,
      source: "Open-Meteo พยากรณ์ 7 วัน · NASA POWER ค่าเฉลี่ย 10 ปี",
      action: "ตรวจแหล่งน้ำสำรอง",
    };
  }

  function monthlyNormals(dailyMap) {
    const years = completeYears(dailyMap);
    const totals = Array(12).fill(0);
    const counts = Array(12).fill(0);
    for (const year of years) {
      for (let month = 0; month < 12; month += 1) {
        let total = 0;
        let missing = false;
        for (let day = new Date(year, month, 1); day.getMonth() === month; day = addDays(day, 1)) {
          const value = rainOn(dailyMap, day);
          if (value === null) { missing = true; break; }
          total += value;
        }
        if (!missing) { totals[month] += total; counts[month] += 1; }
      }
    }
    return totals.map((total, index) => (counts[index] ? total / counts[index] : 0));
  }

  function comparePlan(varietyId, start, water, riskWindows, data, history) {
    const stages = computeStages(varietyId, start, data);
    const fromHistory = history ? historyOverlap(history, stages, riskWindows, start) : undefined;
    const overlap = fromHistory !== undefined ? fromHistory : riskOverlap({ start: stages.flowerStart, end: stages.flowerEnd }, riskWindows);
    const coverage = waterCoverage(water, { start: stages.flowerStart, end: stages.flowerEnd });
    const limitation = stages.warning || (!overlap ? "ไม่ตรงช่วงฝนทิ้งช่วง" : coverage === "none" ? "เสี่ยงขาดน้ำ" : coverage === "unknown" ? "ควรยืนยันน้ำสำรอง" : "");
    return { stages, overlap, coverage, limitation };
  }

  function numberOrZero(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
  }

  function computeProfit(estimate = {}) {
    const area = Math.max(0, numberOrZero(estimate.areaRai));
    const yieldKgPerRai = Math.max(0, numberOrZero(estimate.yieldKgPerRai));
    const price = Math.max(0, numberOrZero(estimate.priceBahtPerTon));
    const costs = estimate.costs || {};
    const seed = Math.max(0, numberOrZero(costs.seed));
    const fertilizer = Math.max(0, numberOrZero(costs.fertilizer));
    const hiredLabor = Math.max(0, numberOrZero(costs.hiredLabor));
    const householdLabor = Math.max(0, numberOrZero(costs.householdLabor));
    const machinery = Math.max(0, numberOrZero(costs.machinery));
    const water = Math.max(0, numberOrZero(costs.water));
    const transport = Math.max(0, numberOrZero(costs.transport));
    const other = Math.max(0, numberOrZero(costs.other));
    const tons = area * yieldKgPerRai / 1000;
    const revenue = tons * price;
    const cashCost = seed + fertilizer + hiredLabor + machinery + water + transport + other;
    const totalCost = cashCost + householdLabor;
    const netProfit = revenue - totalCost;
    return {
      tons, revenue, cashCost, totalCost, cashProfit: revenue - cashCost, netProfit,
      netPerRai: area > 0 ? netProfit / area : 0,
      breakEven: tons > 0 ? totalCost / tons : null,
      scenarios: {
        priceDown10: tons * price * 0.9 - totalCost,
        yieldDown15: tons * 0.85 * price - totalCost,
        both: tons * 0.85 * price * 0.9 - totalCost,
      },
    };
  }

  function priceDelta(series) {
    if (!Array.isArray(series) || series.length < 2) return { pct: null, dir: "flat" };
    const previous = Number(series[series.length - 2]);
    const latest = Number(series[series.length - 1]);
    if (!Number.isFinite(previous) || !Number.isFinite(latest) || previous === 0) return { pct: null, dir: "flat" };
    const pct = Math.round(((latest - previous) / Math.abs(previous)) * 1000) / 10;
    return { pct, dir: pct > 0 ? "up" : pct < 0 ? "down" : "flat" };
  }

  function rotationFits(harvest, nextMainPlant, option, water) {
    const gapDays = dayNumber(nextMainPlant) - dayNumber(harvest) - 14;
    const waterOk = !option.needsWater || Boolean(water?.confirmed && water.access === "yes");
    return { fits: Number(option.days) <= gapDays, gapDays, waterOk };
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function transition(cycle, action, payload = {}, now = new Date()) {
    if (!cycle || typeof cycle !== "object") return { cycle, historyEntry: null, changed: false };
    const next = clone(cycle);
    next.history = Array.isArray(next.history) ? next.history : [];
    if (action === "savePlan" && (cycle.status === "planning" || cycle.status === "planned")) {
      next.plan = clone(payload.plan || payload);
      next.status = "planned";
      next.updatedAt = dateIso(now);
      return { cycle: next, historyEntry: null, changed: true };
    }
    if (action === "confirmPlanting" && cycle.status === "planned") {
      next.status = "planted";
      next.plantedDate = dateIso(payload.plantedDate || now);
      next.harvest = null;
      next.updatedAt = dateIso(now);
      return { cycle: next, historyEntry: null, changed: true };
    }
    if (action === "recordHarvest" && cycle.status === "planted") {
      next.status = "harvested";
      const priceUnit = payload.priceUnit === "kg" ? "kg" : "ton";
      const enteredPrice = numberOrZero(payload.price ?? payload.priceBahtPerTon);
      next.harvest = {
        yieldKg: numberOrZero(payload.yieldKg),
        soldKg: numberOrZero(payload.soldKg),
        buyer: String(payload.buyer || ""),
        priceUnit,
        priceBahtPerTon: priceUnit === "kg" ? enteredPrice * 1000 : enteredPrice,
        actualCostBaht: numberOrZero(payload.actualCostBaht),
        recordedAt: dateIso(now),
      };
      next.updatedAt = dateIso(now);
      return { cycle: next, historyEntry: null, changed: true };
    }
    if (action === "startNewCycle" && cycle.status === "harvested") {
      const historyEntry = { ...clone(cycle), completedAt: dateIso(now) };
      next.history = [...cycle.history, historyEntry];
      next.status = "planning";
      next.plan = null;
      next.plantedDate = null;
      next.harvest = null;
      next.activities = [];
      next.alerts = {};
      next.aiContextConfirmed = false;
      next.estimate = null;
      next.createdAt = dateIso(now);
      next.updatedAt = dateIso(now);
      return { cycle: next, historyEntry, changed: true };
    }
    return { cycle, historyEntry: null, changed: false };
  }

  function alertIsHidden(cycle, id, today) {
    const saved = cycle.alerts?.[id] || {};
    if (saved.doneAt) return true;
    if (!saved.snoozedUntil) return false;
    return asDate(saved.snoozedUntil) > asDate(today);
  }

  function selectedPlanDate(cycle) {
    const plan = cycle.plan;
    if (!plan) return cycle.plantedDate;
    const key = plan.selected || "A";
    return plan[key] || plan.start || cycle.plantedDate;
  }

  function evaluateAlerts(parcel, cycle, today, degraded, data, live) {
    const alerts = [];
    const now = asDate(today);
    const actualStart = (cycle.status === "planted" || cycle.status === "harvested") && cycle.plantedDate;
    const planStart = actualStart || selectedPlanDate(cycle) || defaultPlanStarts(now).A;
    const varietyId = cycle.plan?.variety || parcel.varietyId;
    let stages;
    try {
      stages = computeStages(varietyId, planStart, data);
    } catch {
      return alerts;
    }
    const history = live?.history && live.history.status !== "demo" ? live.history.data : null;
    const fromHistory = history ? historyOverlap(history, stages, data.riskWindows, planStart) : undefined;
    const overlap = fromHistory !== undefined ? fromHistory : riskOverlap({ start: stages.flowerStart, end: stages.flowerEnd }, data.riskWindows);
    const water = cycle.water || parcel.water;
    if (overlap && waterCoverage(water, { start: stages.flowerStart, end: stages.flowerEnd }) !== "enough" && !alertIsHidden(cycle, "A1", now)) {
      alerts.push({
        id: "A1", title: `น้ำอาจไม่พอช่วง${(cycle.plan?.crop || parcel.crop) === "maize" ? "ออกไหม" : "ออกดอก"}`,
        period: `${overlap.label} ${thaiShortDate(overlap.start)}–${thaiShortDate(overlap.end)}`,
        reason: water.confirmed ? "แหล่งน้ำที่ยืนยันยังไม่ครอบคลุมช่วงสำคัญ" : "ยังไม่ได้ยืนยันน้ำสำรองในช่วงสำคัญ",
        source: overlap.fromHistory ? `NASA POWER ย้อนหลัง 10 ปี · ${overlap.years}/${overlap.totalYears} ปี · เกณฑ์ตั้งต้น` : `NASA POWER ย้อนหลัง 10 ปี · ข้อมูลสาธิต · ${overlap.years}/10 ปี`,
        action: "ยืนยันว่ามีน้ำสำรองใช้ได้",
      });
    }
    if (cycle.status === "planted") {
      const actualStages = computeStages(varietyId, cycle.plantedDate || planStart, data);
      const step = currentStage(cycle.status, actualStages, cycle.plantedDate || planStart, now);
      const forecast = live?.forecast && live.forecast.status !== "demo" ? live.forecast.data : null;
      if (step <= 2 && !degraded && !alertIsHidden(cycle, "A2", now)) {
        if (forecast && history) {
          const realAlert = forecastAlert(forecast, normalRain(history, forecast[0]?.date || now, forecast.length), cycle);
          if (realAlert) alerts.push(realAlert);
        } else {
          alerts.push({ id: "A2", title: "ฝนน้อย 7 วันข้างหน้า", period: "อีก 7 วัน", reason: data.forecast.text, source: data.forecast.source, action: "ตรวจแหล่งน้ำสำรอง" });
        }
      }
      const harvest = asDate(cycle.harvestDate || actualStages.harvest);
      const day = asDate(now);
      if (day >= addDays(harvest, -14) && day <= harvest && !alertIsHidden(cycle, "A3", day)) {
        alerts.push({ id: "A3", title: "ใกล้เก็บเกี่ยว", period: `${thaiShortDate(addDays(harvest, -14))}–${thaiShortDate(harvest)}`, reason: "เตรียมแรงงานและตรวจความพร้อมของจุดรับซื้อ", source: "เกณฑ์สาธิต v0.1", action: "ตรวจแผนเก็บเกี่ยว" });
      }
    }
    return alerts.slice(0, 3);
  }

  function estimateDefaults(parcel, data) {
    const buyer = data.buyers[parcel.commodityId]?.[0];
    const costsPerRai = data.defaultCostPerRai[parcel.crop];
    const costs = Object.fromEntries(Object.entries(costsPerRai).map(([key, value]) => [key, value * parcel.areaRai]));
    return {
      areaRai: parcel.areaRai,
      yieldKgPerRai: data.defaultYield[parcel.crop],
      priceBahtPerTon: buyer?.price || 0,
      costs,
    };
  }

  function createDefaultState(data, today) {
    const now = asDate(today);
    const defaults = defaultPlanStarts(now);
    const parcels = {};
    for (const parcel of data.parcels) {
      const planted = parcel.plantedDaysAgo ? addDays(now, -parcel.plantedDaysAgo) : null;
      const plan = parcel.initialStatus === "planted"
        ? { crop: parcel.crop, variety: parcel.varietyId, method: parcel.method, A: dateIso(planted), B: dateIso(planted), selected: "A" }
        : null;
      const stages = planted ? computeStages(parcel.varietyId, planted, data) : null;
      parcels[parcel.id] = {
        facts: clone(parcel.facts || { soil: "ไม่ทราบ", drainage: "ไม่ทราบ", irrigation: "ไม่ทราบ", limits: [] }),
        boundaryHistory: [],
        water: clone(parcel.water),
        cycle: {
          status: parcel.initialStatus,
          plan,
          plantedDate: planted ? dateIso(planted) : null,
          harvestDate: stages ? dateIso(stages.harvest) : null,
          harvest: null,
          estimate: estimateDefaults(parcel, data),
          alerts: {},
          aiContextConfirmed: false,
          activities: clone(parcel.seedActivities || []),
          history: clone(parcel.seedPastCycles || []),
          createdAt: dateIso(planted || now),
          updatedAt: dateIso(now),
        },
      };
    }
    const seedAt = dateIso(now);
    return {
      version: 2,
      tab: "map",
      selectedParcelId: data.parcels[0].id,
      degraded: false,
      simulatedDate: null,
      forecastDate: dateIso(now),
      defaultPlan: { A: dateIso(defaults.A), B: dateIso(defaults.B) },
      parcels,
      userParcels: [],
      alertDelivery: {
        p3: [
          { alertId: "A1", status: "sent", sentAt: seedAt },
          { alertId: "A2", status: "read", sentAt: seedAt, readAt: seedAt },
          { alertId: "A3", status: "responded", sentAt: seedAt, readAt: seedAt, respondedAt: seedAt, response: "เตือนอีกครั้ง" },
        ],
      },
      settings: {
        alerts: { A1: true, A2: true, A3: true, A4: true, forecast: true },
        quietHours: true,
        channel: "line",
      },
      survey: { answers: {}, submittedAt: null },
      profile: { firstName: "ลุงสม", lastName: "ใจดี", phone: "08x-xxx-1234", lineName: "ลุงสม", address: { line: "", amphoe: "", tambon: "" } },
    };
  }

  function mergeState(defaults, stored) {
    const merged = { ...defaults, ...stored, version: 2 };
    merged.parcels = { ...defaults.parcels };
    for (const [id, base] of Object.entries(defaults.parcels)) {
      const saved = stored.parcels?.[id];
      if (!saved || typeof saved !== "object") continue;
      merged.parcels[id] = {
        ...base,
        facts: { ...base.facts, ...(saved.facts || {}) },
        boundaryHistory: Array.isArray(saved.boundaryHistory) ? saved.boundaryHistory : base.boundaryHistory,
        water: { ...base.water, ...(saved.water || {}) },
        cycle: { ...base.cycle, ...(saved.cycle || {}) },
      };
      if (saved.analysis && typeof saved.analysis === "object" && saved.analysis.soil) merged.parcels[id].analysis = saved.analysis;
      if (!Array.isArray(merged.parcels[id].cycle.history)) merged.parcels[id].cycle.history = [];
      if (!Array.isArray(merged.parcels[id].cycle.activities)) merged.parcels[id].cycle.activities = [];
      if (!merged.parcels[id].cycle.alerts || typeof merged.parcels[id].cycle.alerts !== "object") merged.parcels[id].cycle.alerts = {};
    }
    merged.userParcels = Array.isArray(stored.userParcels) ? stored.userParcels : [];
    merged.alertDelivery = { ...defaults.alertDelivery, ...(stored.alertDelivery || {}) };
    merged.settings = {
      ...defaults.settings,
      ...(stored.settings || {}),
      alerts: { ...defaults.settings.alerts, ...(stored.settings?.alerts || {}) },
    };
    merged.survey = { ...defaults.survey, ...(stored.survey || {}), answers: { ...defaults.survey.answers, ...(stored.survey?.answers || {}) } };
    merged.profile = normalizeProfile(stored.profile, defaults.profile);
    const validIds = new Set([...Object.keys(defaults.parcels), ...merged.userParcels.map((parcel) => parcel.id)]);
    if (!validIds.has(merged.selectedParcelId)) merged.selectedParcelId = Object.keys(defaults.parcels)[0];
    if (!["map", "plan", "price", "ask"].includes(merged.tab)) merged.tab = "map";
    return merged;
  }

  // Account details: first/last name kept apart; an older single "name" is split once.
  function normalizeProfile(stored, defaults) {
    const source = stored && typeof stored === "object" ? stored : {};
    let firstName = typeof source.firstName === "string" ? source.firstName : null;
    let lastName = typeof source.lastName === "string" ? source.lastName : null;
    if (firstName === null && typeof source.name === "string" && source.name.trim()) {
      const [first = "", ...rest] = source.name.trim().split(/\s+/);
      firstName = first;
      lastName = rest.join(" ");
    }
    const address = source.address && typeof source.address === "object" ? source.address : {};
    return {
      firstName: firstName ?? defaults.firstName,
      lastName: lastName ?? defaults.lastName,
      phone: typeof source.phone === "string" ? source.phone : defaults.phone,
      lineName: defaults.lineName,
      address: { line: String(address.line || ""), amphoe: String(address.amphoe || ""), tambon: String(address.tambon || "") },
    };
  }

  function fullName(profile) {
    return [profile?.firstName, profile?.lastName].map((part) => String(part || "").trim()).filter(Boolean).join(" ");
  }

  function loadState(storage, data, today) {
    const defaults = createDefaultState(data, today);
    let raw;
    try {
      raw = storage?.getItem(STORAGE_KEY);
    } catch {
      return { state: defaults, persistent: false };
    }
    if (!raw) return { state: defaults, persistent: true };
    let parsed;
    try { parsed = JSON.parse(raw); } catch { return { state: defaults, persistent: true }; }
    if (!parsed || parsed.version !== 2 || !parsed.parcels || typeof parsed.parcels !== "object") return { state: defaults, persistent: true };
    return { state: mergeState(defaults, parsed), persistent: true };
  }

  function saveState(storage, state) {
    try {
      storage?.setItem(STORAGE_KEY, JSON.stringify(state));
      return Boolean(storage);
    } catch {
      return false;
    }
  }

  function resetState(storage) {
    try { storage?.removeItem(STORAGE_KEY); } catch { /* private mode may block storage */ }
  }

  return Object.freeze({
    STORAGE_KEY, RULE_VERSION, isPrototypeHost, defaultPlanStarts, seasonLabel, computeStages, currentStage, monthSegments,
    riskOverlap, waterCoverage, comparePlan, rainEndDate, completeYears, riskYearsFromHistory, normalRain, forecastAlert, monthlyNormals, computeProfit, priceDelta, estimateDefaults, rotationFits, transition, evaluateAlerts,
    createDefaultState, normalizeProfile, fullName, loadState, saveState, resetState, dateIso, thaiShortDate, addDays, asDate,
  });
});
