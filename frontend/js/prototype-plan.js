(function (root) {
  "use strict";

  const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  const WEEKDAYS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
  const STATUS = { planning: "กำลังวางแผน", planned: "วางแผนปลูกแล้ว", planted: "กำลังปลูก", harvested: "เก็บเกี่ยวแล้ว" };

  root.ProtoPlan = {
    create(app) {
      let host = null;
      let routeParcelId = null;
      let showAlternatives = false;
      let historyOpen = false;
      let protectedTap = null;
      let activityId = null;
      let activityIsNew = true;
      const drafts = new Map();
      const editing = new Set();
      const esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
      const state = () => app.state();
      const viewById = (id) => app.view(id);
      const selectedView = () => app.view(routeParcelId || state().selectedParcelId);
      const clone = (value) => JSON.parse(JSON.stringify(value));
      const today = () => app.today();
      const dateIso = (value) => app.logic.dateIso(value);
      const thaiDate = (value) => app.thaiDate(value);
      const number = (value, decimals = 0) => app.thaiNumber(value, decimals);
      const cropName = (crop) => crop === "maize" ? "ข้าวโพด" : "ข้าว";
      const labelsFor = (crop) => ["วางแผน", "ปลูก", crop === "maize" ? "เจริญเติบโต" : "แตกกอ", crop === "maize" ? "ออกไหม" : "ออกดอก", "เก็บเกี่ยว"];
      const plannedDate = (cycle) => cycle.plantedDate || cycle.plan?.[cycle.plan.selected || "A"] || null;
      // null when no growing days are known: nothing may then be worked out from a date.
      const currentStage = ({ varietyId, cycle }) => {
        if (!varietyId) return null;
        const date = plannedDate(cycle) || app.defaultPlan().A;
        const stages = app.logic.computeStages(varietyId, date, app.data);
        if (stages.tooLate && cycle.plantedDate) return null;
        return { stages, step: app.logic.currentStage(cycle.status, stages, date, today()), date };
      };
      const labelForStage = (view, step) => labelsFor(view.crop)[Math.min(4, Math.max(0, step))];
      const varietiesFor = (crop) => Object.entries(app.data.varieties).filter(([, item]) => item.crop === crop && (crop === "rice" || item.type !== "photoperiod"));

      function draftFor(view) {
        const { parcel, cycle, varietyId } = view;
        const basis = `${view.source.crop}|${view.source.varietyName}`;
        const kept = drafts.get(parcel.id);
        if (kept?.basis === basis) return kept;
        const base = cycle.plan || {};
        const defaults = app.defaultPlan();
        const draft = {
          basis, crop: view.crop, variety: varietyId, method: base.method || cycle.method || parcel.method,
          A: base.A || defaults.A, B: base.B || defaults.B, selected: base.selected || "A",
        };
        drafts.set(parcel.id, draft);
        return draft;
      }

      function historyMap(parcel) {
        const result = app.liveHistory?.(parcel.id);
        return result && result.status !== "demo" ? result.data : undefined;
      }

      function comparisonFor(parcel, plan) {
        const water = parcel.water;
        const history = historyMap(parcel);
        return ["A", "B"].map((key) => {
          const start = app.logic.asDate(plan[key]);
          const result = app.logic.comparePlan(plan.variety, start, water, app.data.riskWindows, app.data, history);
          return { key, start, result };
        });
      }

      function riskText(parcel, plan, item) {
        const history = historyMap(parcel);
        if (!history) return "";
        const counts = app.logic.riskYearsFromHistory(history, item.result.stages, app.data.riskWindows, item.start);
        const top = counts.slice().sort((a, b) => b.years - a.years)[0];
        if (!top) return "";
        const rice = plan.crop === "rice";
        const reason = top.id === "rain-end" ? `ฝนหมดก่อน${rice ? "ออกดอก" : "ออกไหม"}จบ` : "ฝนทิ้งช่วงอย่างน้อย 10 วัน";
        return `${reason} ${top.years} ใน ${top.totalYears} ปี`;
      }

      function waterTag(item) {
        if (!item.result.overlap) return `<span class="proto-plan-water proto-tag-neutral">ไม่ตรงช่วงฝนขาด</span>`;
        const labels = {
          enough: ["proto-tag-ok", "น้ำพอ"],
          unknown: ["proto-tag-pending", "ยังไม่รู้ว่าน้ำพอไหม"],
          none: ["proto-tag-danger", "เสี่ยงขาดน้ำ"],
        };
        const [className, label] = labels[item.result.coverage] || labels.unknown;
        return `<span class="proto-plan-water ${className}">${label}</span>`;
      }

      function planTile(parcel, plan, item) {
        const selected = plan.selected === item.key;
        const range = `${thaiDate(item.start)}–${thaiDate(app.logic.addDays(item.start, 6))}`;
        const past = item.start < app.logic.asDate(today());
        const risk = riskText(parcel, plan, item);
        return `<label class="proto-plan-tile ${selected ? "proto-is-selected" : ""}"><span class="proto-plan-choice"><input type="radio" name="selectedPlan" value="${item.key}" ${selected ? "checked" : ""} data-plan-input="selected-plan"><strong>ช่วง ${item.key}</strong></span><input class="proto-plan-date" type="date" name="plan${item.key}" value="${esc(plan[item.key])}" aria-label="วันเริ่มช่วง ${item.key}" data-plan-input="plan-date" data-plan-key="${item.key}"><span class="proto-plan-range">${esc(range)}</span>${risk ? `<span class="proto-plan-risk" data-proto-plan-risk>${esc(risk)}</span>` : ""}${waterTag(item)}${past ? `<span class="proto-date-past">วันที่ผ่านมาแล้ว</span>` : ""}</label>`;
      }

      function compareGrid(parcel, plan, comparison) {
        const rice = plan.crop === "rice";
        const comparisonRole = ["ta", "ble"].join("");
        const row = (label, render) => `<div class="proto-compare-row" role="row"><strong role="rowheader">${label}</strong>${comparison.map((item) => `<span role="cell">${render(item)}</span>`).join("")}</div>`;
        const history = historyMap(parcel);
        return `<div class="proto-compare-grid" role="${comparisonRole}" aria-label="เปรียบเทียบช่วงปลูก"><div class="proto-compare-row proto-compare-head" role="row"><strong role="columnheader">รายการ</strong><strong role="columnheader">ช่วง A</strong><strong role="columnheader">ช่วง B</strong></div>${row("ปลูก", (item) => esc(thaiDate(item.start)))}${row(rice ? "ออกดอก" : "ออกไหม", (item) => esc(thaiDate(item.result.stages.flowerStart)))}${row("เก็บเกี่ยว", (item) => esc(thaiDate(item.result.stages.harvest)))}${history ? row("ปีเสี่ยง", (item) => `<span data-proto-compare-risk>${esc(riskText(parcel, plan, item))}</span>`) : ""}${row("น้ำช่วงนี้", (item) => waterTag(item))}${row("ข้อจำกัด", (item) => esc(!item.result.overlap && !item.result.stages.warning ? "—" : item.result.limitation || "—"))}</div>`;
      }

      function gantt(item, rice) {
        const stages = item.result.stages;
        const start = item.start;
        const end = stages.harvest;
        const axis = app.logic.monthSegments(start, end);
        const axisStyle = axis.map((segment) => `${segment.days}fr`).join(" ");
        const totalDays = Math.max(1, app.logic.addDays(end, 1) - start);
        const mark = (date) => Math.max(0, Math.min(100, (app.logic.asDate(date) - start) / totalDays * 100));
        const bar = (from, to, risk = false) => `<span class="proto-gantt-bar ${risk ? "proto-is-risk" : ""}" style="left:min(${mark(from)}%, calc(100% - 12px));width:max(12px, ${Math.max(0, mark(app.logic.addDays(to, 1)) - mark(from))}%)"></span>`;
        const rows = [["ปลูก", start, app.logic.addDays(start, 1), false], ["เจริญเติบโต", app.logic.addDays(start, 2), app.logic.addDays(stages.flowerStart, -1), false], [rice ? "ออกดอก" : "ออกไหม", stages.flowerStart, stages.flowerEnd, Boolean(item.result.overlap)], ["เก็บเกี่ยว", stages.harvest, stages.harvest, false]];
        return `<div class="proto-gantt"><div class="proto-gantt-months" style="grid-template-columns:${axisStyle}" aria-label="เดือนตั้งแต่เริ่มช่วงถึงเก็บเกี่ยว">${axis.map(({ month, year }) => `<span class="proto-gantt-month" data-proto-gantt-month aria-label="${MONTHS[month - 1]} ${year + 543}">${MONTHS[month - 1]}</span>`).join("")}</div>${rows.map(([label, from, to, risk]) => `<div class="proto-gantt-row"><span class="proto-gantt-label">${label}</span><span class="proto-gantt-track">${bar(from, to, risk)}</span></div>`).join("")}</div><p class="proto-sr-only">ระยะปลูก ${esc(thaiDate(start))} · ${rice ? "ออกดอก" : "ออกไหม"} ${esc(thaiDate(stages.flowerStart))} ถึง ${esc(thaiDate(stages.flowerEnd))} · เก็บเกี่ยว ${esc(thaiDate(stages.harvest))}</p>`;
      }

      function alertsFor({ parcel, cycle, varietyId }) {
        if (!varietyId) return [];
        const alerts = app.logic.evaluateAlerts(parcel, cycle, today(), Boolean(state().degraded), app.data, {
          forecast: app.liveForecast?.(parcel.id),
          history: app.liveHistory?.(parcel.id),
        });
        // Never warn about a real parcel from sample rain.
        return app.visibleAlerts(alerts.filter((alert) => !alert.sample));
      }

      function deliveryRows(cycle, alerts) {
        const saved = cycle.alerts || {};
        const rows = alerts.filter((alert) => !saved[alert.id]).map((alert) => ({ id: alert.id, label: "ขึ้นเตือนอยู่", date: dateIso(today()) }));
        for (const [id, item] of Object.entries(saved)) {
          rows.push(item.respondedAt ? { id, label: `ตอบกลับ · ${item.response}`, date: item.respondedAt } : { id, label: "เปิดอ่าน", date: item.readAt || item.sentAt });
        }
        return rows.sort((a, b) => String(b.date).localeCompare(String(a.date)))
          .map((item) => `<div class="proto-history-item"><strong>${esc(alertTitle(item.id))}</strong><small>${esc(item.label)} · ${esc(thaiDate(item.date))}</small></div>`).join("");
      }

      function alertTitle(id) {
        return ({ A1: "น้ำอาจไม่พอช่วงออกดอก", A2: "ฝนน้อย 7 วันข้างหน้า", A3: "ใกล้เก็บเกี่ยว", A4: "เตือนงานในแปลง" })[id] || "การแจ้งเตือน";
      }

      function renderAlerts(cycle, alerts) {
        const rows = alerts.length ? alerts.map((alert) => `<article class="proto-alert" data-proto-alert="${esc(alert.id)}"><div class="proto-alert-content"><span class="proto-alert-icon">${app.icon("warn")}</span><div class="proto-alert-copy"><h3>${esc(alert.title)}</h3><p>${esc(alert.period)} · ${esc(alert.reason)}</p></div></div><div class="proto-alert-actions">${alert.id === "A1" ? `<button class="proto-alert-confirm" data-plan-action="confirm-water">ตอบเรื่องน้ำ</button>` : ""}<button class="proto-alert-action" data-plan-action="alert-detail" data-alert-id="${esc(alert.id)}">เหตุผล</button><button class="proto-alert-action" data-plan-action="alert-snooze" data-alert-id="${esc(alert.id)}">เตือนอีก 3 วัน</button><button class="proto-alert-action" data-plan-action="alert-done" data-alert-id="${esc(alert.id)}">ทำแล้ว</button></div></article>`).join("") : `<p class="proto-empty">ตอนนี้ไม่มีเรื่องต้องระวัง</p>`;
        const history = deliveryRows(cycle, alerts);
        return `<section class="proto-section" aria-label="คำเตือน"><h2 class="proto-section-title">คำเตือน</h2><div class="proto-alert-list">${rows}</div></section><section class="proto-section">${history ? `<button class="proto-history-toggle proto-row" data-plan-action="toggle-alert-history" aria-expanded="${historyOpen}"><span class="proto-row-text"><strong>ประวัติแจ้งเตือน</strong><small>คำเตือนที่เคยขึ้น และสิ่งที่คุณทำ</small></span><span class="proto-row-chevron">${app.icon("chevron-down")}</span></button><div class="proto-history" ${historyOpen ? "" : "hidden"}>${history}</div>` : `<div class="proto-row proto-history-empty"><span class="proto-row-text"><strong>ประวัติแจ้งเตือน</strong><small>ยังไม่เคยมีคำเตือน</small></span></div>`}</section>`;
      }

      function forecastFor(parcel) {
        const live = app.liveForecast?.(parcel.id);
        if (live?.data?.length) return live;
        const date = today();
        const data = app.data.forecastDemo.slice(0, 7).map((item, index) => ({ ...item, date: dateIso(app.logic.addDays(date, index)) }));
        return { status: "demo", data, source: { label: "ตัวอย่าง" }, fetchedAt: null };
      }

      function renderRain(parcel) {
        const forecast = forecastFor(parcel);
        const days = forecast.data.slice(0, 3);
        const total = days.reduce((sum, day) => sum + (Number(day.mm) || 0), 0);
        const max = Math.max(5, ...days.map((day) => Number(day.mm) || 0));
        const rows = days.map((day) => {
          const date = app.logic.asDate(day.date);
          const todayKey = dateIso(today());
          const tomorrowKey = dateIso(app.logic.addDays(today(), 1));
          const dayName = dateIso(date) === todayKey ? "วันนี้" : dateIso(date) === tomorrowKey ? "พรุ่งนี้" : WEEKDAYS[date.getDay()];
          const mm = Number(day.mm) || 0;
          return `<div class="proto-rain-day" data-proto-rain-day><span class="proto-rain-name"><strong>${dayName}</strong><small>${esc(thaiDate(date))}</small></span><span class="proto-rain-track"><span class="proto-rain-bar" style="width:${Math.round(mm / max * 100)}%"></span></span><span class="proto-rain-value"><strong>${number(mm, 1)} มม.</strong><small>${day.pct == null ? "ไม่ทราบ" : `${Number(day.pct) >= 70 ? "ตกแน่" : Number(day.pct) >= 30 ? "อาจตก" : "ไม่น่าตก"} (${number(day.pct)}%)`}</small></span></div>`;
        }).join("");
        const real = forecast.status === "live" || forecast.status === "cached";
        const source = real ? `ที่มา ${esc(forecast.source?.label || "Open-Meteo")}` : "ยังดึงพยากรณ์จริงไม่ได้ ตัวเลขนี้เป็นตัวอย่าง";
        const freshness = forecast.fetchedAt ? ` · อัปเดต ${esc(thaiDate(new Date(forecast.fetchedAt)))}` : "";
        return `<section class="proto-section proto-rain-card" aria-label="ฝน 3 วันข้างหน้า"><h2 class="proto-section-title"><span>ฝน 3 วันข้างหน้า${real ? "" : ` ${app.sampleTag}`}</span><span class="proto-section-meta">รวม ${number(total, 1)} มม.</span></h2><div class="proto-rain-list">${rows}</div><p class="proto-source-line">${source}${freshness}</p></section>`;
      }

      function stageBar(view, current) {
        if (view.cycle.status !== "planted" || !current) return "";
        const labels = labelsFor(view.crop).slice(1);
        const step = Math.max(0, Math.min(3, current.step - 1));
        return `<div class="proto-progress" aria-hidden="true">${labels.map((_, index) => `<span class="proto-progress-segment ${index < step ? "proto-is-done" : ""} ${index === step ? "proto-is-current" : ""}"></span>`).join("")}</div><ol class="proto-stage-list" aria-label="ระยะการปลูก">${labels.map((label, index) => `<li class="proto-step ${index < step ? "proto-is-done" : ""} ${index === step ? "proto-is-current" : ""}"><span>${label}</span></li>`).join("")}</ol>`;
      }

      function actionFor(view, current) {
        if (!view.varietyId && ["planned", "planted"].includes(view.cycle.status)) return { id: "chooseVariety", label: "เลือกพันธุ์ที่ใกล้เคียง" };
        return app.parcels.nextAction(view, current?.step || 0, today());
      }

      const canChangeAnswer = (view) => view.saved && view.cycle.status !== "harvested" && !view.cycle.history.length
        && Boolean(view.parcel.plantingDate) && view.parcel.plantingDate <= dateIso(new Date());

      const answerButtons = (parcel) => `<div class="proto-answer-actions"><button class="proto-button proto-button-primary proto-primary-cta" data-plan-action="answer-planted">ปลูกแล้ว เมื่อ ${esc(thaiDate(parcel.plantingDate))}</button><button class="proto-button proto-button-neutral" data-plan-action="answer-not-planted">ยังไม่ได้ปลูก</button></div>`;

      function renderQuestion({ parcel, crop }) {
        return `<section class="proto-section proto-status-card" aria-label="ปลูกหรือยัง"><h2 class="proto-status-title">ปลูก${cropName(crop)}แปลงนี้หรือยัง</h2><p class="proto-copy">คุณเคยใส่วันปลูกไว้ ${esc(thaiDate(parcel.plantingDate))}</p>${answerButtons(parcel)}</section>`;
      }

      function renderVarietyPicker(view) {
        const options = varietiesFor(view.crop).map(([id, item]) => `<option value="${esc(id)}">${esc(item.name)}</option>`).join("");
        return `<section class="proto-section proto-status-card" aria-label="เลือกพันธุ์ที่ใกล้เคียง"><p class="proto-eyebrow">ตอนนี้ควรทำอะไร</p><h2 class="proto-status-title">เลือกพันธุ์ที่ใกล้เคียง</h2><p class="proto-copy">ยังไม่รู้ว่าพันธุ์ ${esc(view.parcel.varietyName || "ที่ปลูก")} ใช้เวลากี่วัน เลือกพันธุ์ที่อายุใกล้กันแทน</p><label class="proto-field">พันธุ์ที่ใกล้เคียง<select name="calcVariety"><option value="">— เลือกพันธุ์ —</option>${options}</select></label><button class="proto-button proto-button-primary proto-primary-cta" data-plan-action="save-variety">บันทึกพันธุ์</button></section>`;
      }

      function renderNowAction(view, current, action) {
        const summary = action.id === "confirmWater" ? "บอกว่ามีน้ำอะไรใช้ และใช้ได้เดือนไหน"
          : action.id === "choosePlan" ? "ดูว่าควรปลูกช่วงไหน น้ำถึงจะพอ"
            : action.id === "confirmPlanting" ? "ใส่วันที่ปลูกจริง จะได้รู้วันเก็บเกี่ยวที่ใกล้เคียงขึ้น"
              : action.id === "logActivity" ? `จดงานที่ทำในแปลง · ${labelForStage(view, current.step)}`
                : action.id === "recordSale" ? "จดว่าเก็บได้เท่าไร ขายได้เท่าไร"
                  : "เก็บรอบก่อนไว้ให้แล้ว ดูย้อนหลังได้";
        return `<section class="proto-section proto-status-card" aria-label="ตอนนี้ควรทำอะไร"><p class="proto-eyebrow">ตอนนี้ควรทำอะไร</p><h2 class="proto-status-title">${esc(action.label)}</h2><p class="proto-copy">${esc(summary)}</p>${stageBar(view, current)}<button class="proto-button proto-button-primary proto-primary-cta" data-plan-action="next-action" data-action-id="${action.id}">${app.icon(action.id === "confirmWater" ? "drop" : action.id === "newCycle" ? "add" : action.id === "logActivity" ? "add" : action.id === "recordSale" ? "harvest" : action.id === "confirmPlanting" ? "confirm" : "calendar")}${esc(action.label)}</button></section>`;
      }

      function planSection(view) {
        const { parcel, cycle } = view;
        const activePlan = cycle.plan && !editing.has(parcel.id) ? cycle.plan : null;
        if (["planted", "harvested"].includes(cycle.status)) return plantedSection(view);
        const plan = activePlan ? { ...activePlan, crop: view.crop, variety: view.varietyId, B: activePlan.B || activePlan.A } : draftFor(view);
        const rice = plan.crop === "rice";
        const varieties = varietiesFor(plan.crop);
        const variety = app.data.varieties[plan.variety];
        if (activePlan && !variety) return `<section class="proto-section" aria-label="แผนปลูก" data-plan-section="plan"><h2 class="proto-section-title">แผนปลูก</h2><div class="proto-detail-row"><span>วันปลูกตามแผน</span><strong>${esc(thaiDate(plannedDate(cycle)))}</strong></div></section>`;
        const unknownName = plan.crop === view.source.crop && !view.source.varietyId && view.source.varietyName;
        const varietyField = `<label class="proto-field">${variety && !unknownName ? "พันธุ์" : "เลือกพันธุ์ที่ใกล้เคียง"}<select name="variety" data-plan-input="variety" required>${variety ? "" : `<option value="" selected>— เลือกพันธุ์ —</option>`}${varieties.map(([id, item]) => `<option value="${esc(id)}" ${plan.variety === id ? "selected" : ""}>${esc(item.name)}</option>`).join("")}</select></label>${unknownName ? `<p class="proto-hint">ยังไม่รู้ว่าพันธุ์ ${esc(unknownName)} ใช้เวลากี่วัน เลือกพันธุ์ที่อายุใกล้กันแทน</p>` : ""}`;
        const methods = rice ? ["นาดำ", "นาหว่าน"] : ["หยอดเมล็ด"];
        const methodOptions = methods.map((method) => `<option ${plan.method === method ? "selected" : ""}>${method}</option>`).join("");
        const cropField = `<label class="proto-field">พืช<select name="crop" data-plan-input="crop"><option value="rice" ${rice ? "selected" : ""}>ข้าว</option><option value="maize" ${!rice ? "selected" : ""}>ข้าวโพดเลี้ยงสัตว์</option></select></label>`;
        const methodField = `<label class="proto-field">วิธีปลูก<select name="method" data-plan-input="method">${methodOptions}</select></label>`;
        if (!variety) return `<section class="proto-section" aria-label="แผนปลูก" data-plan-section="plan"><h2 class="proto-section-title">แผนปลูก</h2><div class="proto-form-grid">${cropField}${varietyField}${methodField}</div><p class="proto-plan-recommendation">เลือกพันธุ์ก่อน แล้วจะบอกว่าควรปลูกและเก็บเกี่ยวช่วงไหน</p></section>`;
        const comparison = comparisonFor(parcel, plan);
        const selected = comparison.find((item) => item.key === plan.selected) || comparison[0];
        const varietyDays = variety?.harvestRange ? variety.harvestRange.join("–")
          : variety?.dry ? `${variety.harvestDays} วัน (นาปี) หรือ ${variety.dry.harvestDays}` : variety?.harvestDays || "—";
        const guidance = `${variety?.type === "photoperiod" ? "พันธุ์นี้ออกดอกตามฤดู ไม่ว่าปลูกวันไหน" : `อายุประมาณ ${varietyDays} วัน`}${variety?.unverified ? " (รอตรวจ)" : ""}`;
        const source = variety?.source || "ค่าประมาณ";
        const sourceHtml = variety?.sourceUrl ? `<a class="proto-source-link" href="${esc(variety.sourceUrl)}" target="_blank" rel="noopener">${esc(source)}</a>` : esc(source);
        const coverage = selected.result.coverage === "enough" ? "น้ำพอ" : selected.result.coverage === "none" ? "ควรตรวจน้ำ" : "ยังไม่รู้ว่าน้ำพอไหม";
        const rain = selected.result.overlap ? selected.result.overlap.label : "ไม่ตรงช่วงฝนขาด";
        const recommendation = selected.result.stages.tooLate ? `${selected.result.stages.warning} · เลือกวันที่ปลูกใหม่` : `แนะนำปลูก ${thaiDate(selected.start)}–${thaiDate(app.logic.addDays(selected.start, 6))} · ${rain} · ${coverage}`;
        const selectedSaved = activePlan && activePlan[activePlan.selected || "A"];
        const savedDetails = selectedSaved ? (() => {
          const result = app.logic.comparePlan(plan.variety, selectedSaved, parcel.water, app.data.riskWindows, app.data, historyMap(parcel));
          if (result.stages.tooLate) return `<div class="proto-plan-date-list"><div class="proto-detail-row"><span>วันปลูกตามแผน</span><strong>${esc(thaiDate(selectedSaved))}</strong></div></div><p class="proto-plan-recommendation">${esc(result.stages.warning)} · ปรับช่วงปลูกหรือพันธุ์</p>`;
          return `<div class="proto-plan-date-list"><div class="proto-detail-row"><span>วันปลูกตามแผน</span><strong>${esc(thaiDate(selectedSaved))}</strong></div><div class="proto-detail-row"><span>${rice ? "ออกดอก" : "ออกไหม"}</span><strong>${esc(thaiDate(result.stages.flowerStart))}–${esc(thaiDate(result.stages.flowerEnd))}</strong></div><div class="proto-detail-row"><span>น่าจะเก็บเกี่ยวได้</span><strong>${esc(harvestText(result.stages))}</strong></div></div>`;
        })() : "";
        const alternatives = `<div class="proto-plan-alternatives" ${showAlternatives ? "" : "hidden"}><div class="proto-plan-grid">${comparison.map((item) => planTile(parcel, plan, item)).join("")}</div>${historyMap(parcel) ? `<p class="proto-hint">นับจากฝนจริงย้อนหลัง 10 ปี · ${esc(source)}</p>` : `<p class="proto-hint">ช่วงเสี่ยงฝนเป็นตัวอย่าง · ${esc(source)}</p>`}${compareGrid(parcel, plan, comparison)}<section class="proto-section proto-plan-timeline"><h3 class="proto-section-title">แต่ละระยะของช่วง ${selected.key}</h3>${gantt(selected, rice)}</section></div>`;
        return `<section class="proto-section" aria-label="แผนปลูก" data-plan-section="plan"><h2 class="proto-section-title">แผนปลูก</h2>${activePlan ? `<p class="proto-copy">${view.saved ? "บันทึกแผนแล้ว" : "วันปลูกจากหน้าแผนที่"} · ${esc(cropName(plan.crop))}พันธุ์ ${esc(view.varietyLabel)}</p>${savedDetails}<button class="proto-button proto-button-neutral proto-plan-edit" data-plan-action="edit-plan">ปรับช่วงปลูก</button>` : `<div class="proto-form-grid">${cropField}${varietyField}${methodField}<p class="proto-hint">${esc(guidance)} · ที่มา ${sourceHtml}</p></div><p class="proto-plan-recommendation">${esc(recommendation)}</p><div class="proto-plan-actions"><button class="proto-button proto-button-primary proto-primary-cta" data-plan-action="use-window">${app.icon("confirm")}ใช้ช่วงนี้</button><button class="proto-link-button" data-plan-action="show-alternatives" aria-expanded="${showAlternatives}">${showAlternatives ? "ซ่อนทางเลือกอื่น" : "ดูทางเลือกอื่น (ช่วง A/B และเหตุผล)"}</button></div>${alternatives}`}</section>`;
      }

      function harvestText(stages) {
        return dateIso(stages.harvestFrom) === dateIso(stages.harvestTo) ? `ประมาณ ${thaiDate(stages.harvest)}`
          : `ประมาณ ${thaiDate(stages.harvestFrom)}–${thaiDate(stages.harvestTo)}`;
      }

      function plantedSection(view) {
        const { cycle, varietyId } = view;
        const computed = varietyId ? app.logic.computeStages(varietyId, cycle.plantedDate, app.data) : null;
        const stages = computed && !computed.tooLate ? computed : null;
        const late = computed?.tooLate ? `<p class="proto-plan-recommendation">${esc(computed.warning)} · ยังบอกวันเก็บเกี่ยวไม่ได้ ดูวันที่ปลูกหรือพันธุ์อีกครั้ง</p>` : "";
        const row = (label, value) => `<div class="proto-detail-row"><span>${label}</span><strong>${esc(value)}</strong></div>`;
        return `<section class="proto-section" aria-label="แผนปลูก" data-plan-section="plan"><h2 class="proto-section-title">รอบปลูกนี้</h2><p class="proto-copy">${esc(cropName(view.crop))}พันธุ์ ${esc(view.varietyLabel)}</p><div class="proto-plan-date-list">${row("วันปลูกจริง", thaiDate(cycle.plantedDate))}${stages ? `${row(view.crop === "maize" ? "ออกไหม" : "ออกดอก", `ประมาณ ${thaiDate(stages.flowerStart)}–${thaiDate(stages.flowerEnd)}`)}${row("น่าจะเก็บเกี่ยวได้", harvestText(stages))}` : ""}</div>${late}<p class="proto-hint">แก้วันปลูกที่นี่แล้ว วันที่ในหน้าแผนที่จะไม่เปลี่ยนตาม</p></section>`;
      }

      function activityLabel(type) {
        return app.data.activityTypes.find((item) => item.id === type)?.label || "งานอื่น ๆ";
      }

      function activitiesSection(cycle) {
        const activities = (cycle.activities || []).slice().sort((a, b) => String(b.createdAt || b.date).localeCompare(String(a.createdAt || a.date)));
        const rows = activities.length ? activities.map((item) => {
          const type = app.data.activityTypes.find((entry) => entry.id === item.type);
          const glyph = type?.icon === "water" ? "drop" : type?.icon || "info";
          return `<button type="button" class="proto-activity-item" data-plan-action="edit-activity" data-activity-id="${esc(item.id)}" aria-label="แก้งาน ${esc(activityLabel(item.type))} ${esc(thaiDate(item.date))}"><span class="proto-row-icon">${app.icon(glyph)}</span><span class="proto-activity-copy"><strong>${esc(activityLabel(item.type))}</strong><small>${esc(thaiDate(item.date))}${item.note ? ` · ${esc(item.note)}` : ""}</small></span>${item.costBaht != null && Number.isFinite(Number(item.costBaht)) ? `<strong class="proto-activity-cost">${number(item.costBaht)} บาท</strong>` : ""}<span class="proto-row-chevron">${app.icon("chevron-down")}</span></button>`;
        }).join("") : `<p class="proto-empty">รอบนี้ยังไม่ได้จดงาน</p>`;
        return `<section class="proto-section" aria-label="งานในแปลง"><div class="proto-section-heading"><h2 class="proto-section-title">งานในแปลง</h2><button class="proto-button proto-button-neutral" data-plan-action="add-activity">+ บันทึกงาน</button></div><div class="proto-activity-list">${rows}</div></section>`;
      }

      function saleSummary(cycle, parcel) {
        const harvest = cycle.harvest;
        if (!harvest || cycle.status !== "harvested") return `<p class="proto-empty">ถึงช่วงเก็บเกี่ยวแล้วค่อยมาจดตรงนี้</p>`;
        const revenue = Number(harvest.soldKg || 0) * Number(harvest.priceBahtPerTon || 0) / 1000;
        const cost = Number(harvest.actualCostBaht || 0);
        const profit = revenue - cost;
        const rai = Number(parcel.areaRai || (parcel.areaM2 || 0) / 1600);
        return `<div class="proto-cycle-summary" aria-label="สรุปผลรอบนี้"><h3 class="proto-section-title">สรุปผลรอบนี้</h3><dl class="proto-output-list"><div class="proto-output-pair"><dt>ผลผลิต</dt><dd>${number(harvest.yieldKg)} กก.</dd></div><div class="proto-output-pair"><dt>ขายแล้ว</dt><dd>${number(harvest.soldKg)} กก.</dd></div><div class="proto-output-pair"><dt>ผู้ซื้อ</dt><dd>${esc(harvest.buyer || "ยังไม่ระบุ")}</dd></div><div class="proto-output-pair"><dt>รายรับ</dt><dd>${number(revenue)} บาท</dd></div><div class="proto-output-pair"><dt>ต้นทุน</dt><dd>${number(cost)} บาท</dd></div><div class="proto-output-pair"><dt>กำไร (จากที่ขายได้จริง)</dt><dd>${number(profit)} บาท</dd></div><div class="proto-output-pair"><dt>กำไรต่อไร่</dt><dd>${number(rai > 0 ? profit / rai : 0)} บาท/ไร่</dd></div></dl></div>`;
      }

      function saleSection(view, current) {
        const { cycle, parcel } = view;
        return `<section class="proto-section" aria-label="ผลผลิตและการขาย"><h2 class="proto-section-title">ผลผลิตและการขาย</h2>${saleSummary(cycle, parcel)}${cycle.status === "planted" && (!current || current.step >= 4) ? `<button class="proto-button proto-button-neutral" data-plan-action="open-sale">บันทึกผลผลิตและการขาย</button>` : ""}</section>`;
      }

      function rotationSection(view) {
        if (!view.varietyId || !currentStage(view)) return "";
        return `<section class="proto-section" aria-label="พืชหมุนเวียน"><div class="proto-section-heading"><h2 class="proto-section-title">พืชหมุนเวียน</h2><button class="proto-button proto-button-neutral" data-plan-action="rotation">ดูพืชที่เหมาะ</button></div><p class="proto-hint">ดูว่าหลังเก็บเกี่ยวปลูกอะไรต่อได้</p></section>`;
      }

      function pastCycles(cycle) {
        const history = cycle.history;
        if (!history.length) return `<p class="proto-empty">ยังไม่มีรอบปลูกก่อนหน้า</p>`;
        return `<div class="proto-past-cycles">${history.map((item) => {
          const crop = item.crop;
          const harvest = item.harvest || {};
          const summary = harvest.yieldKg ? `${number(harvest.yieldKg)} กก. · ขาย ${number(harvest.soldKg)} กก. · กำไร ${number((Number(harvest.soldKg || 0) * Number(harvest.priceBahtPerTon || 0) / 1000) - Number(harvest.actualCostBaht || 0))} บาท` : "ไม่ได้จดผลผลิต";
          return `<article class="proto-past-cycle"><strong>${esc(app.logic.seasonLabel(crop, item.plantedDate || item.completedAt || today()))} · ${cropName(crop)}</strong><span>${esc(item.plantedDate ? `ปลูก ${thaiDate(item.plantedDate)}` : "ไม่ระบุวันปลูก")}${item.completedAt ? ` · เก็บเกี่ยว ${esc(thaiDate(item.completedAt))}` : ""}</span><small>${summary}</small></article>`;
        }).join("")}</div>`;
      }

      function listStatus(view, current, action) {
        const storeStatus = app.store.getStatus();
        if (!view.supported) return { text: "ยังวางแผนพืชนี้ไม่ได้" };
        if (["idle", "loading"].includes(storeStatus)) return { text: "กำลังโหลดแผน" };
        if (storeStatus === "failed") return { text: "โหลดแผนไม่ได้" };
        if (view.unanswered) return { text: "ยังไม่ได้ตอบว่าปลูกหรือยัง", needs: true };
        const needed = { chooseVariety: "ต้องเลือกพันธุ์", confirmWater: "รอตอบเรื่องน้ำ", confirmPlanting: "รอใส่วันปลูกจริง", recordSale: "ถึงช่วงเก็บเกี่ยว" }[action.id];
        if (needed) return { text: needed, needs: true };
        const { status, plantedDate } = view.cycle;
        if (status === "planted" && !current) return { text: "ปลูกแล้ว" };
        if (status === "planted") return { text: `${labelForStage(view, current.step)} · วันที่ ${number(Math.max(1, Math.floor((today() - app.logic.asDate(plantedDate)) / 86400000)))}` };
        return { text: STATUS[status] };
      }

      function renderList(target) {
        host = target;
        routeParcelId = null;
        bind();
        const blocked = app.gate();
        if (blocked) { target.innerHTML = `<div class="proto-pane">${blocked}</div>`; return; }
        const rows = app.allParcels().map(({ id }) => {
          const view = viewById(id);
          const current = currentStage(view);
          return { parcel: view.source, view, ...listStatus(view, current, actionFor(view, current)) };
        });
        const content = app.parcels.orderParcelList(rows).map(({ parcel, view, text, needs }) => `<button class="proto-plan-list-row" data-plan-parcel="${esc(parcel.id)}"><span class="proto-plan-list-icon">${app.icon("parcels")}</span><span class="proto-plan-list-copy"><strong>${esc(parcel.name)}</strong><small>${esc(view.supported ? cropName(view.crop) : parcel.cropLabel)} · ${esc(parcel.areaText)}</small></span><span class="proto-status-pill ${needs ? "proto-tag-pending" : "proto-tag-neutral"}">${esc(text)}</span></button>`).join("");
        target.innerHTML = `<div class="proto-pane"><section class="proto-section" aria-label="แปลงของฉัน"><h2 class="proto-section-title">แปลงของฉัน</h2><div class="proto-plan-list">${content}</div></section></div>`;
      }

      function renderParcel(target, id) {
        const view = viewById(id);
        if (!view) return renderList(target);
        host = target;
        routeParcelId = id;
        bind();
        const { source, cycle } = view;
        const storeStatus = app.store.getStatus();
        const page = (subtitle, body) => { target.innerHTML = `<div class="proto-pane proto-plan-page"><header class="proto-plan-page-header"><button class="proto-plan-back" data-plan-action="back-list" aria-label="กลับไปแปลงของฉัน">${app.icon("undo")}</button><div><h2>${esc(source.name)}</h2><p>${esc(subtitle)}</p></div></header>${body}</div>`; };
        const basics = [[source.cropLabel, app.parcels.varietyText(source.varietyName)].filter(Boolean).join(" "), source.areaText].filter(Boolean).join(" · ");
        const note = (title, text) => `<section class="proto-section"><h2 class="proto-section-title">${title}</h2><p class="proto-copy">${text}</p></section>`;
        if (!view.supported) return page(basics, `${note("ยังวางแผนพืชนี้ไม่ได้", "ตอนนี้วางแผนได้เฉพาะข้าวและข้าวโพดเลี้ยงสัตว์")}${renderRain(source)}`);
        if (["idle", "loading"].includes(storeStatus)) return page(basics, `${note("กำลังโหลดแผน…", "รอสักครู่")}${renderRain(source)}`);
        // Without the saved answers, asking or guessing here could contradict them.
        if (storeStatus === "failed") return page(basics, renderRain(source));
        if (view.unanswered) return page(basics, `${renderQuestion(view)}${renderRain(source)}`);
        const current = currentStage(view);
        const action = actionFor(view, current);
        const season = app.logic.seasonLabel(view.crop, plannedDate(cycle) || app.defaultPlan().A);
        return page(`${season} · ${STATUS[cycle.status]}`, `${action.id === "chooseVariety" ? renderVarietyPicker(view) : renderNowAction(view, current, action)}
          ${canChangeAnswer(view) ? `<button class="proto-link-button proto-change-answer" data-plan-action="change-answer">เปลี่ยนคำตอบว่าปลูกแล้วหรือยัง</button>` : ""}
          ${renderAlerts(cycle, alertsFor(view))}
          ${renderRain(source)}
          ${planSection(view)}
          ${activitiesSection(cycle)}
          ${saleSection(view, current)}
          ${rotationSection(view)}
          <section class="proto-section" aria-label="รอบปลูกก่อนหน้า"><h2 class="proto-section-title">รอบปลูกก่อนหน้า</h2>${pastCycles(cycle)}</section>
          <p class="proto-footer">ข้อมูลเก็บไว้ในบัญชีของคุณ · คำแนะนำเบื้องต้น ผู้เชี่ยวชาญยังไม่ได้ตรวจ</p>`);
      }

      const field = (name) => document.querySelector(`.proto-overlay [name="${name}"]`)?.value || "";

      async function saveAnswer(view, planted, button) {
        const { source, cycle: shown } = view;
        // The same answer again changes nothing, and must not wipe a saved plan.
        if (view.saved && planted === (shown.status === "planted") && (!planted || shown.plantedDateSource === "parcel")) return app.closeOverlay();
        const saved = await app.runSave(button, () => app.saveCycle(source, (cycle) => {
          const variety = cycle.plan?.variety || cycle.calcVariety || (cycle.crop === source.crop ? source.varietyId : null);
          const base = { ...cycle, calcVariety: variety, plan: null };
          return planted
            ? { ...base, status: "planted", plantedDate: source.plantingDate, plantedDateSource: "parcel", harvestDate: app.harvestDateFor(variety, source.plantingDate) }
            : { ...base, status: "planning", plantedDate: null, plantedDateSource: null, harvestDate: null };
        }), planted ? "บันทึกว่าปลูกแล้ว" : "บันทึกว่ายังไม่ได้ปลูก");
        if (saved) { drafts.delete(source.id); editing.delete(source.id); app.render(); }
      }

      function saveVariety({ source }, button) {
        const variety = host.querySelector('[name="calcVariety"]')?.value;
        if (!variety) return app.showToast("เลือกพันธุ์ก่อน");
        return app.runSave(button, () => app.saveCycle(source, (cycle) => ({
          ...cycle, calcVariety: variety, plan: cycle.plan ? { ...cycle.plan, variety } : null,
          harvestDate: app.harvestDateFor(variety, cycle.plantedDate),
        })), "บันทึกพันธุ์แล้ว");
      }

      function startNewCycle({ source }, button) {
        return app.runSave(button, async () => {
          await app.store.closeCycle(source.id);
          drafts.delete(source.id);
        }, "เริ่มรอบใหม่แล้ว");
      }

      function openAlert(id) {
        const view = selectedView();
        const alert = alertsFor(view).find((item) => item.id === id);
        if (!alert) return;
        if (view.saved && !view.cycle.alerts[id]?.readAt) {
          const day = dateIso(today());
          app.saveQuietly(view.source, (cycle) => ({ ...cycle, alerts: { ...cycle.alerts, [id]: { sentAt: day, ...cycle.alerts[id], readAt: day } } }));
        }
        const body = `<h3 class="proto-section-title">${esc(alert.title)}</h3><dl class="proto-detail-list"><div class="proto-detail-pair"><dt>เหตุการณ์</dt><dd>${esc(alert.title)}</dd></div><div class="proto-detail-pair"><dt>ช่วงเวลา</dt><dd>${esc(alert.period)}</dd></div><div class="proto-detail-pair"><dt>เหตุผล</dt><dd>${esc(alert.reason)}</dd></div><div class="proto-detail-pair"><dt>แหล่งข้อมูล</dt><dd>${esc(alert.source)}</dd></div><div class="proto-detail-pair"><dt>ควรตรวจอะไร</dt><dd>${esc(alert.action)}</dd></div></dl><p class="proto-hint">คำแนะนำเบื้องต้น ผู้เชี่ยวชาญยังไม่ได้ตรวจ</p><div class="proto-plan-alert-buttons"><button class="proto-button proto-button-neutral" data-plan-action="alert-snooze" data-alert-id="${esc(id)}">เตือนอีกครั้ง 3 วัน</button><button class="proto-button proto-button-primary" data-plan-action="alert-done" data-alert-id="${esc(id)}">ทำแล้ว</button></div>`;
        app.openOverlay("รายละเอียดคำเตือน", body, { footer: "" });
      }

      function respondAlert(id, response, button) {
        const { source } = selectedView();
        const day = dateIso(today());
        const done = response === "ทำแล้ว";
        return app.runSave(button, () => app.saveCycle(source, (cycle) => ({ ...cycle, alerts: { ...cycle.alerts, [id]: {
          sentAt: day, ...cycle.alerts[id], respondedAt: day, response,
          ...(done ? { doneAt: day } : { snoozedUntil: dateIso(app.logic.addDays(today(), 3)) }),
        } } })), done ? "บันทึกว่าทำแล้ว" : "เตือนอีกครั้งใน 3 วัน");
      }

      function openPlanting({ cycle }) {
        const body = `<label class="proto-field">วันที่ปลูกจริง<input type="date" name="actualPlantDate" value="${esc(plannedDate(cycle) || dateIso(today()))}"></label><p class="proto-hint">ใช้นับว่าข้าวหรือข้าวโพดโตถึงไหนแล้ว วันที่ในหน้าแผนที่จะไม่เปลี่ยนตาม</p>`;
        app.openOverlay("ใส่วันปลูกจริง", body, { kind: "dialog", footer: `<button class="proto-button proto-button-primary" data-plan-action="confirm-planting-submit">บันทึกวันปลูก</button>` });
      }

      function savePlanting(button) {
        const { source, varietyId } = selectedView();
        const value = field("actualPlantDate");
        if (!value) return app.showToast("กรุณาเลือกวันที่ปลูกจริง");
        if (value > dateIso(today())) return app.showToast("วันปลูกจริงต้องไม่เกินวันนี้");
        return app.runSave(button, () => app.saveCycle(source, (cycle) => ({
          ...cycle, status: "planted", plantedDate: value, plantedDateSource: "plan", harvestDate: app.harvestDateFor(varietyId, value),
        })), "บันทึกวันปลูกจริงแล้ว");
      }

      function openActivity(job = null) {
        // Made once per form, so a second tap or a retry can never create a second job.
        activityId = job?.id || window.crypto.randomUUID();
        activityIsNew = !job;
        const types = app.data.activityTypes.map((item) => `<label class="proto-activity-choice"><input type="radio" name="activityType" value="${esc(item.id)}" ${job?.type === item.id ? "checked" : ""}><span class="proto-row-icon">${app.icon(item.icon === "water" ? "drop" : item.icon)}</span><strong>${esc(item.label)}</strong></label>`).join("");
        const body = `<fieldset class="proto-fieldset"><legend>เลือกงานที่ทำ</legend><div class="proto-activity-choices">${types}</div></fieldset><label class="proto-field">วันที่ทำ<input type="date" name="activityDate" value="${esc(job?.date || dateIso(today()))}"></label><label class="proto-field">หมายเหตุ (ไม่บังคับ)<textarea name="activityNote" rows="2" maxlength="1000">${esc(job?.note || "")}</textarea></label><label class="proto-field">ค่าใช้จ่าย (บาท · ไม่บังคับ)<input type="number" min="0" step="1" name="activityCost" value="${esc(job?.costBaht ?? "")}"></label>`;
        app.openOverlay(job ? "แก้งานในแปลง" : "บันทึกงานในแปลง", body, { footer: activityFooter(!job) });
      }

      function activityFooter(isNew) {
        return `<button class="proto-button proto-button-primary" data-plan-action="save-activity">${isNew ? "บันทึกงาน" : "บันทึก"}</button>${isNew ? "" : `<button class="proto-button proto-button-danger" data-plan-action="ask-delete-activity">ลบงานนี้</button>`}`;
      }

      // The question takes the place of the buttons, so what was typed stays if the answer is no.
      function askDeleteActivity(asking) {
        const footer = document.querySelector(".proto-overlay .proto-sheet-footer");
        if (!footer) return;
        footer.innerHTML = asking ? `<p class="proto-delete-question" role="alert">ลบงานนี้ใช่ไหม ลบแล้วเอาคืนไม่ได้</p><button class="proto-button proto-button-danger-solid" data-plan-action="delete-activity">ลบเลย</button><button class="proto-button proto-button-neutral" data-plan-action="keep-activity">ไม่ลบ</button>`
          : activityFooter(false);
        footer.querySelector(asking ? '[data-plan-action="keep-activity"]' : '[data-plan-action="ask-delete-activity"]').focus();
      }

      function deleteActivity(button) {
        const { source } = selectedView();
        const id = activityId;
        return app.runSave(button, () => app.store.deleteActivity(source.id, id), "ลบงานแล้ว", { busy: "กำลังลบ", failed: "ลบไม่สำเร็จ ลองอีกครั้ง" });
      }

      function saveActivity(button) {
        const { source, saved } = selectedView();
        const { activity, error } = app.parcels.readActivity({
          type: document.querySelector('.proto-overlay [name="activityType"]:checked')?.value,
          date: field("activityDate"), note: field("activityNote"), costBaht: field("activityCost"),
        }, app.data.activityTypes);
        if (error) return app.showToast(error);
        const id = activityId;
        protectRapidSecondTap(button);
        return app.runSave(button, async () => {
          if (!saved && !app.store.cycleFor(source.id)) await app.saveCycle(source, (cycle) => cycle);
          await app.store.saveActivity(source.id, { ...activity, id });
        }, activityIsNew ? "บันทึกงานในแปลงแล้ว" : "แก้งานแล้ว");
      }

      function openSale(view) {
        const estimate = app.estimateFor(view);
        const costs = Object.values(estimate.costs || {}).reduce((sum, value) => sum + Number(value || 0), 0);
        const yieldKg = Math.round(Number(estimate.areaRai || 0) * Number(estimate.yieldKgPerRai || 0));
        const price = Number(estimate.priceBahtPerTon || 0) / 1000;
        const body = `<div class="proto-form-grid"><label class="proto-field">ผลผลิตที่เก็บได้ (กก.)<input type="number" min="0" step="1" name="yieldKg" value="${yieldKg}"></label><label class="proto-field">ขายแล้ว (กก.)<input type="number" min="0" step="1" name="soldKg" value="${yieldKg}"></label><label class="proto-field">หน่วยราคา<select name="priceUnit"><option value="kg">บาท/กก.</option><option value="ton">บาท/ตัน</option></select></label><label class="proto-field">ราคาขาย <span data-plan-price-unit>บาท/กก.</span><input type="number" min="0" step="0.01" name="salePrice" value="${esc(price.toFixed(2))}"></label><label class="proto-field">ผู้ซื้อ (ไม่บังคับ)<input type="text" name="buyer" maxlength="200"></label><label class="proto-field">ต้นทุนจริงรวม (บาท)<input type="number" min="0" step="1" name="actualCost" value="${Math.round(costs)}"></label></div><p class="proto-hint">ตัวเลขที่ใส่ไว้ให้เป็นค่าประมาณ แก้ให้ตรงกับของจริงก่อนบันทึก</p>`;
        app.openOverlay("บันทึกผลผลิตและการขาย", body, { kind: "dialog", footer: `<button class="proto-button proto-button-primary" data-plan-action="record-harvest-submit">บันทึกผลผลิตและการขาย</button>` });
      }

      function recordSale(button) {
        const { source } = selectedView();
        const values = { yieldKg: field("yieldKg"), soldKg: field("soldKg"), priceUnit: field("priceUnit"), price: field("salePrice"), buyer: field("buyer").trim(), actualCostBaht: field("actualCost") };
        if (["yieldKg", "soldKg", "price", "actualCostBaht"].some((key) => values[key] === "" || Number(values[key]) < 0)) return app.showToast("กรอกตัวเลขให้ครบ และต้องไม่ติดลบ");
        protectRapidSecondTap(button);
        return app.runSave(button, () => app.saveCycle(source, (cycle) => {
          const result = app.logic.transition(cycle, "recordHarvest", values, today());
          // Already recorded from another phone: show that record instead of claiming this one was saved.
          if (!result.changed) throw Object.assign(new Error("already recorded"), { conflict: true });
          return result.cycle;
        }), "บันทึกผลผลิตและการขายแล้ว");
      }

      function openRotation(view) {
        const { parcel, cycle, varietyId } = view;
        if (!varietyId || !currentStage(view)) return;
        const start = plannedDate(cycle) || draftFor(view)[draftFor(view).selected];
        const choice = app.logic.comparePlan(varietyId, start, parcel.water, app.data.riskWindows, app.data, historyMap(parcel));
        const nextDate = app.logic.defaultPlanStarts(app.logic.addDays(choice.stages.harvest, 30)).A;
        const body = app.data.rotationOptions.map((option) => {
          const result = app.logic.rotationFits(choice.stages.harvest, nextDate, option, parcel.water);
          return `<div class="proto-rotation-option"><div class="proto-rotation-head"><strong>${esc(option.name)} · ${option.days} วัน</strong><span class="proto-status-pill ${result.fits ? "proto-tag-ok" : "proto-tag-pending"}">${result.fits ? "มีช่วงเวลาพอ" : "ช่วงเวลาไม่พอ"}</span></div><span class="proto-rotation-summary">ว่าง ${number(result.gapDays)} วันหลังเตรียมแปลง · น้ำ: ${result.waterOk ? "พอ" : "ยังไม่รู้"}</span><span class="proto-small">ก่อนปลูก ดูก่อนว่ามีคนรับซื้อ และน้ำพอไหม</span></div>`;
        }).join("");
        app.openOverlay("หลังเก็บเกี่ยวปลูกอะไรต่อได้", `${body}<p class="proto-hint">คำแนะนำเบื้องต้น ผู้เชี่ยวชาญยังไม่ได้ตรวจ</p>`);
      }

      async function savePlan(view, button) {
        const { source } = view;
        const { basis, ...plan } = clone(draftFor(view));
        if (!plan.variety) return app.showToast("เลือกพันธุ์ก่อน");
        if (!plan.method || !plan.A || !plan.B) return app.showToast("เลือกวิธีปลูกและช่วงปลูกให้ครบ");
        const saved = await app.runSave(button, () => app.saveCycle(source, (cycle) => ({
          ...cycle, status: "planned", crop: plan.crop, calcVariety: plan.variety, plan,
          varietyName: plan.crop === source.crop && source.varietyName ? source.varietyName : app.data.varieties[plan.variety].name,
          // Profit numbers of another crop no longer apply.
          estimate: cycle.crop === plan.crop ? cycle.estimate : null,
        })), "บันทึกแผนปลูกแล้ว");
        if (!saved) return;
        drafts.delete(source.id);
        editing.delete(source.id);
        showAlternatives = false;
        app.render();
      }

      function onChange(event) {
        const target = event.target;
        if (!host || !target.matches("[data-plan-input]")) return;
        const input = target.dataset.planInput;
        const view = selectedView();
        if (!view) return;
        const plan = draftFor(view);
        if (input === "crop") {
          plan.crop = target.value;
          plan.variety = plan.crop === view.source.crop ? view.source.varietyId : null;
          plan.method = plan.crop === "maize" ? "หยอดเมล็ด" : "นาดำ";
        } else if (input === "variety") plan.variety = target.value;
        else if (input === "method") plan.method = target.value;
        else if (input === "plan-date") { if (!target.value) return app.showToast("เลือกวันที่"); plan[target.dataset.planKey] = target.value; }
        else if (input === "selected-plan") plan.selected = target.value;
        app.render();
      }

      function onClick(event) {
        const action = event.target.closest?.("[data-plan-action]");
        if (!action) return;
        if (host && !host.contains(action) && !action.closest(".proto-overlay")) return;
        const name = action.dataset.planAction;
        const view = selectedView();
        event.preventDefault();
        if (name === "show-alternatives") { showAlternatives = !showAlternatives; app.render(); if (showAlternatives) host?.querySelector(".proto-plan-alternatives")?.scrollIntoView({ block: "nearest" }); return; }
        if (name === "back-list") { app.go("#plan"); return; }
        if (!view) return;
        if (name === "next-action") {
          const next = actionFor(view, currentStage(view));
          if (next.id === "confirmWater") return app.openWaterSheet();
          if (next.id === "choosePlan") { host.querySelector('[data-plan-section="plan"]')?.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
          if (next.id === "confirmPlanting") return openPlanting(view);
          if (next.id === "logActivity") return openActivity();
          if (next.id === "recordSale") return openSale(view);
          if (next.id === "newCycle") return void startNewCycle(view, action);
          return;
        }
        if (name === "answer-planted" || name === "answer-not-planted") return void saveAnswer(view, name === "answer-planted", action);
        if (name === "change-answer") return app.openOverlay(`ปลูก${cropName(view.crop)}แปลงนี้หรือยัง`, answerButtons(view.source));
        if (name === "save-variety") return void saveVariety(view, action);
        if (name === "confirm-water") return app.openWaterSheet();
        if (name === "use-window") return void savePlan(view, action);
        if (name === "edit-plan") { editing.add(view.source.id); showAlternatives = true; return app.render(); }
        if (name === "alert-detail") return openAlert(action.dataset.alertId);
        if (name === "alert-done") return void respondAlert(action.dataset.alertId, "ทำแล้ว", action);
        if (name === "alert-snooze") return void respondAlert(action.dataset.alertId, "เตือนอีกครั้ง", action);
        if (name === "toggle-alert-history") { historyOpen = !historyOpen; app.render(); return; }
        if (name === "add-activity") return openActivity();
        if (name === "edit-activity") {
          const job = view?.cycle.activities?.find((item) => item.id === action.dataset.activityId);
          return job ? openActivity(job) : undefined;
        }
        if (name === "ask-delete-activity") return askDeleteActivity(true);
        if (name === "keep-activity") return askDeleteActivity(false);
        if (name === "delete-activity") return void deleteActivity(action);
        if (name === "save-activity") return void saveActivity(action);
        if (name === "open-sale") return openSale(view);
        if (name === "record-harvest-submit") return void recordSale(action);
        if (name === "confirm-planting-submit") return void savePlanting(action);
        if (name === "rotation") return openRotation(view);
      }

      function onUnitChange(event) {
        if (event.target.name !== "priceUnit") return;
        const sheet = event.target.closest(".proto-sheet");
        const input = sheet?.querySelector('[name="salePrice"]');
        const label = sheet?.querySelector("[data-plan-price-unit]");
        if (!input || !label) return;
        const previous = event.target.dataset.previousUnit || "kg";
        const next = event.target.value;
        if (previous !== next) {
          const value = Number(input.value) || 0;
          input.value = (next === "ton" ? value * 1000 : value / 1000).toFixed(next === "kg" ? 2 : 0);
        }
        label.textContent = next === "kg" ? "บาท/กก." : "บาท/ตัน";
        event.target.dataset.previousUnit = next;
      }

      function protectRapidSecondTap(button) {
        const bounds = button.getBoundingClientRect();
        protectedTap = {
          left: bounds.left,
          right: bounds.right,
          top: bounds.top,
          bottom: bounds.bottom,
          until: performance.now() + 650,
        };
      }

      function onClickCapture(event) {
        const tab = event.target.closest?.("[data-proto-tab]");
        if (!tab || !protectedTap || performance.now() > protectedTap.until) return;
        if (event.clientX < protectedTap.left || event.clientX > protectedTap.right || event.clientY < protectedTap.top || event.clientY > protectedTap.bottom) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        protectedTap = null;
      }

      function bind() {
        if (bound) return;
        bound = true;
        document.addEventListener("click", onClickCapture, true);
        document.addEventListener("click", onClick);
        document.addEventListener("change", onChange);
        document.addEventListener("change", onUnitChange);
      }

      let bound = false;
      return {
        renderList,
        renderParcel,
        forget() { drafts.clear(); editing.clear(); showAlternatives = false; historyOpen = false; },
        destroy() {
          if (!bound) return;
          document.removeEventListener("click", onClickCapture, true);
          document.removeEventListener("click", onClick);
          document.removeEventListener("change", onChange);
          document.removeEventListener("change", onUnitChange);
          bound = false;
          host = null;
        },
      };
    },
  };
})(window);
