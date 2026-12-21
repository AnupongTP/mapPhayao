(function (root) {
  "use strict";

  const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  const WEEKDAYS = ["อา.", "จ.", "อ.", "พ.", "พฤ.", "ศ.", "ส."];
  const STATUS = { planning: "กำลังวางแผน", planned: "วางแผนปลูกแล้ว", planted: "กำลังปลูก", harvested: "เก็บเกี่ยวแล้ว" };
  const STATUS_DELIVERY = { sent: "ส่งแล้ว", read: "เปิดอ่าน", responded: "ตอบกลับ" };

  root.ProtoPlan = {
    create(app) {
      let host = null;
      let showAlternatives = false;
      let historyOpen = false;
      let saving = false;
      let protectedTap = null;
      const drafts = new Map();
      const esc = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
      const state = () => app.state();
      const parcels = () => app.allParcels();
      const parcelById = (id) => parcels().find((parcel) => parcel.id === id);
      const parcelState = (parcel) => app.parcelState(parcel.id);
      const cycleFor = (parcel) => parcelState(parcel).cycle || parcel.cycle || { status: "planning", plan: null, activities: [], alerts: {}, history: [] };
      const waterFor = (parcel) => parcelState(parcel).water || parcel.water || {};
      const clone = (value) => JSON.parse(JSON.stringify(value));
      const today = () => app.today();
      const dateIso = (value) => app.logic.dateIso(value);
      const thaiDate = (value) => app.thaiDate(value);
      const number = (value, decimals = 0) => app.thaiNumber(value, decimals);
      const cropName = (crop) => crop === "maize" ? "ข้าวโพด" : "ข้าว";
      const currentStage = (parcel, cycle) => {
        const plan = cycle.plan || draftFor(parcel, cycle);
        const date = cycle.plantedDate || plan[plan.selected || "A"] || state().defaultPlan.A;
        const stages = app.logic.computeStages(plan.variety || parcel.varietyId, date, app.data);
        return { stages, step: app.logic.currentStage(cycle.status, stages, date, today()), date };
      };
      const labelForStage = (parcel, cycle, step) => {
        const labels = ["วางแผน", "ปลูก", cycle.plan?.crop === "maize" || parcel.crop === "maize" ? "เจริญเติบโต" : "แตกกอ", cycle.plan?.crop === "maize" || parcel.crop === "maize" ? "ออกไหม" : "ออกดอก", "เก็บเกี่ยว"];
        return labels[Math.min(4, Math.max(0, step))];
      };

      function draftFor(parcel, cycle = cycleFor(parcel)) {
        if (drafts.has(parcel.id)) return drafts.get(parcel.id);
        const base = cycle.plan || {};
        const defaults = state().defaultPlan;
        const draft = {
          crop: base.crop || parcel.crop,
          variety: base.variety || parcel.varietyId,
          maizeType: base.maizeType || parcel.maizeType || "feed",
          method: base.method || parcel.method || (parcel.crop === "maize" ? "หยอดเมล็ด" : "นาดำ"),
          A: base.A || defaults.A,
          B: base.B || defaults.B,
          selected: base.selected || "A",
        };
        drafts.set(parcel.id, draft);
        return draft;
      }

      function historyMap(parcel) {
        const result = app.liveHistory?.(parcel.id);
        return result && result.status !== "demo" ? result.data : undefined;
      }

      function comparisonFor(parcel, plan) {
        const water = waterFor(parcel);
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
        if (!item.result.overlap) return `<span class="proto-plan-water proto-tag-neutral">ไม่ชนช่วงเสี่ยงฝน</span>`;
        const labels = {
          enough: ["proto-tag-ok", "น้ำพอ · ยืนยันแล้ว"],
          unknown: ["proto-tag-pending", "ควรยืนยันน้ำ"],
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
        return `<div class="proto-compare-grid" role="${comparisonRole}" aria-label="เปรียบเทียบช่วงปลูก"><div class="proto-compare-row proto-compare-head" role="row"><strong role="columnheader">รายการ</strong><strong role="columnheader">ช่วง A</strong><strong role="columnheader">ช่วง B</strong></div>${row("ปลูก", (item) => esc(thaiDate(item.start)))}${row(rice ? "ออกดอก" : "ออกไหม", (item) => esc(thaiDate(item.result.stages.flowerStart)))}${row("เก็บเกี่ยว", (item) => esc(thaiDate(item.result.stages.harvest)))}${history ? row("ปีเสี่ยง", (item) => `<span data-proto-compare-risk>${esc(riskText(parcel, plan, item))}</span>`) : ""}${row("น้ำช่วงสำคัญ", (item) => waterTag(item))}${row("ข้อจำกัด", (item) => esc(!item.result.overlap && !item.result.stages.warning ? "—" : item.result.limitation || "—"))}</div>`;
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

      function alertsFor(parcel, cycle) {
        const parcelData = { ...parcel, water: waterFor(parcel) };
        const alerts = app.logic.evaluateAlerts(parcelData, cycle, today(), Boolean(state().degraded), app.data, {
          forecast: app.liveForecast?.(parcel.id),
          history: app.liveHistory?.(parcel.id),
        });
        return app.visibleAlerts(alerts);
      }

      function ensureDelivery(parcel, alerts) {
        if (!alerts.length) return;
        const delivery = state().alertDelivery[parcel.id] || (state().alertDelivery[parcel.id] = []);
        let changed = false;
        for (const alert of alerts) {
          if (delivery.some((item) => item.alertId === alert.id)) continue;
          delivery.push({ alertId: alert.id, status: "sent", sentAt: dateIso(today()) });
          changed = true;
        }
        if (changed) app.save();
      }

      function deliveryRows(parcel) {
        return (state().alertDelivery[parcel.id] || []).slice().reverse().map((item) => {
          const label = STATUS_DELIVERY[item.status] || STATUS_DELIVERY.sent;
          const response = item.status === "responded" && item.response ? ` · ${item.response}` : "";
          const date = item.respondedAt || item.readAt || item.sentAt;
          return `<div class="proto-history-item"><strong>${esc(app.data.alertTitles?.[item.alertId] || alertTitle(item.alertId))}</strong><small>${label}${esc(response)} · ${esc(thaiDate(date))}</small></div>`;
        }).join("");
      }

      function alertTitle(id) {
        return ({ A1: "น้ำอาจไม่พอช่วงออกดอก", A2: "ฝนน้อย 7 วันข้างหน้า", A3: "ใกล้เก็บเกี่ยว", A4: "เตือนงานในแปลง" })[id] || "การแจ้งเตือน";
      }

      function renderAlerts(parcel, alerts) {
        ensureDelivery(parcel, alerts);
        const rows = alerts.length ? alerts.map((alert) => `<article class="proto-alert" data-proto-alert="${esc(alert.id)}"><div class="proto-alert-content"><span class="proto-alert-icon">${app.icon("warn")}</span><div class="proto-alert-copy"><h3>${esc(alert.title)}</h3><p>${esc(alert.period)} · ${esc(alert.reason)}</p></div></div><div class="proto-alert-actions">${alert.id === "A1" ? `<button class="proto-alert-confirm" data-plan-action="confirm-water">ยืนยันน้ำ</button>` : ""}<button class="proto-alert-action" data-plan-action="alert-detail" data-alert-id="${esc(alert.id)}">เหตุผล</button><button class="proto-alert-action" data-plan-action="alert-snooze" data-alert-id="${esc(alert.id)}">เตือนอีก 3 วัน</button><button class="proto-alert-action" data-plan-action="alert-done" data-alert-id="${esc(alert.id)}">ทำแล้ว</button></div></article>`).join("") : `<p class="proto-empty">ยังไม่มีคำเตือนที่ต้องดำเนินการ</p>`;
        const history = deliveryRows(parcel);
        return `<section class="proto-section" aria-label="คำเตือน"><h2 class="proto-section-title">คำเตือน</h2><div class="proto-alert-list">${rows}</div></section><section class="proto-section">${history ? `<button class="proto-history-toggle proto-row" data-plan-action="toggle-alert-history" aria-expanded="${historyOpen}"><span class="proto-row-text"><strong>ประวัติแจ้งเตือน</strong><small>รายการส่งและการตอบกลับ</small></span><span class="proto-row-chevron">${app.icon("chevron-down")}</span></button><div class="proto-history" ${historyOpen ? "" : "hidden"}>${history}</div>` : `<div class="proto-row proto-history-empty"><span class="proto-row-text"><strong>ประวัติแจ้งเตือน</strong><small>ยังไม่มีการแจ้งเตือน</small></span></div>`}</section>`;
      }

      function forecastFor(parcel) {
        const live = app.liveForecast?.(parcel.id);
        if (live?.data?.length) return live;
        const date = today();
        const data = app.data.forecastDemo.slice(0, 7).map((item, index) => ({ ...item, date: dateIso(app.logic.addDays(date, index)) }));
        return { status: "demo", data, source: { label: "ข้อมูลสาธิต" }, fetchedAt: null };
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
        const source = forecast.status === "live" || forecast.status === "cached" ? esc(forecast.source?.label || "Open-Meteo") : "ข้อมูลสาธิต";
        const freshness = forecast.fetchedAt ? ` · อัปเดต ${esc(thaiDate(new Date(forecast.fetchedAt)))}` : "";
        return `<section class="proto-section proto-rain-card" aria-label="ฝน 3 วันข้างหน้า"><h2 class="proto-section-title"><span>ฝน 3 วันข้างหน้า</span><span class="proto-section-meta">รวม ${number(total, 1)} มม.</span></h2><div class="proto-rain-list">${rows}</div><p class="proto-source-line">${source}${freshness}</p></section>`;
      }

      function stageBar(parcel, cycle, current) {
        if (cycle.status !== "planted") return "";
        const labels = ["ปลูก", "แตกกอ", "ออกดอก", "เก็บเกี่ยว"];
        const step = Math.max(0, Math.min(3, current.step - 1));
        return `<div class="proto-progress" aria-hidden="true">${labels.map((_, index) => `<span class="proto-progress-segment ${index < step ? "proto-is-done" : ""} ${index === step ? "proto-is-current" : ""}"></span>`).join("")}</div><ol class="proto-stage-list" aria-label="ระยะการปลูก">${labels.map((label, index) => `<li class="proto-step ${index < step ? "proto-is-done" : ""} ${index === step ? "proto-is-current" : ""}"><span>${label}</span></li>`).join("")}</ol>`;
      }

      function actionFor(parcel, cycle, current) {
        return app.parcels.nextAction(parcelState(parcel), current.step, today());
      }

      function renderNowAction(parcel, cycle, current, action) {
        const summary = action.id === "confirmWater" ? "ยืนยันแหล่งน้ำและช่วงที่เข้าถึงได้ของแปลงนี้"
          : action.id === "choosePlan" ? "เลือกช่วงปลูกที่เหมาะกับพันธุ์และน้ำที่มี"
            : action.id === "confirmPlanting" ? "วันที่จริงช่วยให้คำเตือนและช่วงเก็บเกี่ยวตรงขึ้น"
              : action.id === "logActivity" ? `จดงานที่ทำในแปลง · ${labelForStage(parcel, cycle, current.step)}`
                : action.id === "recordSale" ? "บันทึกน้ำหนัก ราคา และต้นทุนหลังเก็บเกี่ยว"
                  : "รอบก่อนเก็บไว้ในประวัติแล้ว";
        return `<section class="proto-section proto-status-card" aria-label="ตอนนี้ควรทำอะไร"><p class="proto-eyebrow">ตอนนี้ควรทำอะไร</p><h2 class="proto-status-title">${esc(action.label)}</h2><p class="proto-copy">${esc(summary)}</p>${stageBar(parcel, cycle, current)}<button class="proto-button proto-button-primary proto-primary-cta" data-plan-action="next-action" data-action-id="${action.id}">${app.icon(action.id === "confirmWater" ? "drop" : action.id === "newCycle" ? "add" : action.id === "logActivity" ? "add" : action.id === "recordSale" ? "harvest" : action.id === "confirmPlanting" ? "confirm" : "calendar")}${esc(action.label)}</button></section>`;
      }

      function planSection(parcel, cycle) {
        const plan = draftFor(parcel, cycle);
        const rice = plan.crop === "rice";
        const varieties = Object.entries(app.data.varieties).filter(([, item]) => item.crop === plan.crop && (rice || item.type !== "photoperiod"));
        if (!varieties.some(([id]) => id === plan.variety)) plan.variety = varieties[0]?.[0] || parcel.varietyId;
        const comparison = comparisonFor(parcel, plan);
        const selected = comparison.find((item) => item.key === plan.selected) || comparison[0];
        const activePlan = cycle.plan;
        const variety = app.data.varieties[plan.variety] || app.data.varieties[parcel.varietyId];
        const guidance = variety?.type === "photoperiod" ? "พันธุ์ไวต่อช่วงแสง · ออกดอกตามฤดู" : `อายุประมาณ ${variety?.harvestDays || "—"} วัน`;
        const source = variety?.source || "ค่าตั้งต้น";
        const coverage = selected.result.coverage === "enough" ? "น้ำพอ" : selected.result.coverage === "none" ? "ควรตรวจน้ำ" : "ควรยืนยันน้ำ";
        const rain = selected.result.overlap ? selected.result.overlap.label : "ฝนไม่ชนช่วงเสี่ยง";
        const recommendation = `แนะนำปลูก ${thaiDate(selected.start)}–${thaiDate(app.logic.addDays(selected.start, 6))} · ${rain} · ${coverage}`;
        const selectedSaved = activePlan && activePlan[activePlan.selected || "A"];
        const savedDetails = selectedSaved ? (() => {
          const result = app.logic.comparePlan(activePlan.variety || parcel.varietyId, selectedSaved, waterFor(parcel), app.data.riskWindows, app.data, historyMap(parcel));
          return `<div class="proto-plan-date-list"><div class="proto-detail-row"><span>วันปลูกตามแผน</span><strong>${esc(thaiDate(selectedSaved))}</strong></div><div class="proto-detail-row"><span>${rice ? "ออกดอก" : "ออกไหม"}</span><strong>${esc(thaiDate(result.stages.flowerStart))}–${esc(thaiDate(result.stages.flowerEnd))}</strong></div><div class="proto-detail-row"><span>เก็บเกี่ยวคาดหมาย</span><strong>${esc(thaiDate(result.stages.harvest))}</strong></div></div>`;
        })() : "";
        const alternatives = `<div class="proto-plan-alternatives" ${showAlternatives ? "" : "hidden"}><div class="proto-plan-grid">${comparison.map((item) => planTile(parcel, plan, item)).join("")}</div>${historyMap(parcel) ? `<p class="proto-hint">ปีเสี่ยงนับจากฝนรายวัน 10 ปี · ${esc(source)}</p>` : `<p class="proto-hint">ช่วงเสี่ยงใช้ข้อมูลสาธิต · ${esc(source)}</p>`}${compareGrid(parcel, plan, comparison)}<section class="proto-section proto-plan-timeline"><h3 class="proto-section-title">ระยะสำคัญของช่วง ${selected.key}</h3>${gantt(selected, rice)}</section></div>`;
        return `<section class="proto-section" aria-label="แผนปลูก" data-plan-section="plan"><h2 class="proto-section-title">แผนปลูก</h2>${activePlan ? `<p class="proto-copy">บันทึกแผนแล้ว · ${esc(rice ? "ข้าว" : "ข้าวโพด")}พันธุ์${esc(variety?.name || "ไม่ระบุ")}</p>${savedDetails}<button class="proto-button proto-button-neutral proto-plan-edit" data-plan-action="edit-plan">ปรับช่วงปลูก</button>` : `<div class="proto-form-grid"><label class="proto-field">พืช<select name="crop" data-plan-input="crop"><option value="rice" ${rice ? "selected" : ""}>ข้าว</option><option value="maize" ${!rice ? "selected" : ""}>ข้าวโพด</option></select></label><label class="proto-field">พันธุ์<select name="variety" data-plan-input="variety">${varieties.map(([id, item]) => `<option value="${esc(id)}" ${plan.variety === id ? "selected" : ""}>${esc(item.name)}</option>`).join("")}</select></label>${!rice ? `<label class="proto-field">ชนิดข้าวโพด<select name="maizeType" data-plan-input="maize-type"><option value="feed" ${plan.maizeType === "feed" ? "selected" : ""}>ข้าวโพดเลี้ยงสัตว์</option><option value="sweet" disabled>ข้าวโพดหวาน · ยังไม่มีเกณฑ์</option></select></label>` : ""}<label class="proto-field">วิธีปลูก<select name="method" data-plan-input="method">${(rice ? ["นาดำ", "นาหว่าน"] : ["หยอดเมล็ด"]).map((method) => `<option ${plan.method === method ? "selected" : ""}>${method}</option>`).join("")}</select></label><p class="proto-hint">${esc(guidance)} · เกณฑ์จาก ${esc(source)}</p></div><p class="proto-plan-recommendation">${esc(recommendation)}</p><div class="proto-plan-actions"><button class="proto-button proto-button-primary proto-primary-cta" data-plan-action="use-window">${app.icon("confirm")}ใช้ช่วงนี้</button><button class="proto-link-button" data-plan-action="show-alternatives" aria-expanded="${showAlternatives}">${showAlternatives ? "ซ่อนทางเลือกอื่น" : "ดูทางเลือกอื่น (ช่วง A/B และเหตุผล)"}</button></div>${alternatives}`}</section>`;
      }

      function activityLabel(type) {
        return app.data.activityTypes.find((item) => item.id === type)?.label || "งานอื่น ๆ";
      }

      function activitiesSection(cycle) {
        const activities = (cycle.activities || []).slice().sort((a, b) => String(b.createdAt || b.date).localeCompare(String(a.createdAt || a.date)));
        const rows = activities.length ? activities.map((item) => {
          const type = app.data.activityTypes.find((entry) => entry.id === item.type);
          const glyph = type?.icon === "water" ? "drop" : type?.icon || "info";
          return `<article class="proto-activity-item"><span class="proto-row-icon">${app.icon(glyph)}</span><span class="proto-activity-copy"><strong>${esc(activityLabel(item.type))}</strong><small>${esc(thaiDate(item.date))}${item.note ? ` · ${esc(item.note)}` : ""}</small></span>${Number.isFinite(Number(item.costBaht)) ? `<strong class="proto-activity-cost">${number(item.costBaht)} บาท</strong>` : ""}</article>`;
        }).join("") : `<p class="proto-empty">ยังไม่มีงานที่บันทึกในรอบนี้</p>`;
        return `<section class="proto-section" aria-label="งานในแปลง"><div class="proto-section-heading"><h2 class="proto-section-title">งานในแปลง</h2><button class="proto-button proto-button-neutral" data-plan-action="add-activity">+ บันทึกงาน</button></div><div class="proto-activity-list">${rows}</div></section>`;
      }

      function saleSummary(cycle, parcel) {
        const harvest = cycle.harvest;
        if (!harvest || cycle.status !== "harvested") return `<p class="proto-empty">บันทึกผลผลิตและการขายหลังถึงช่วงเก็บเกี่ยว</p>`;
        const revenue = Number(harvest.soldKg || 0) * Number(harvest.priceBahtPerTon || 0) / 1000;
        const cost = Number(harvest.actualCostBaht || 0);
        const profit = revenue - cost;
        const rai = Number(parcel.areaRai || (parcel.areaM2 || 0) / 1600);
        return `<div class="proto-cycle-summary" aria-label="สรุปผลรอบนี้"><h3 class="proto-section-title">สรุปผลรอบนี้</h3><dl class="proto-output-list"><div class="proto-output-pair"><dt>ผลผลิต</dt><dd>${number(harvest.yieldKg)} กก.</dd></div><div class="proto-output-pair"><dt>ขายแล้ว</dt><dd>${number(harvest.soldKg)} กก.</dd></div><div class="proto-output-pair"><dt>ผู้ซื้อ</dt><dd>${esc(harvest.buyer || "ยังไม่ระบุ")}</dd></div><div class="proto-output-pair"><dt>รายรับ</dt><dd>${number(revenue)} บาท</dd></div><div class="proto-output-pair"><dt>ต้นทุน</dt><dd>${number(cost)} บาท</dd></div><div class="proto-output-pair"><dt>กำไร (จากที่ขายได้จริง)</dt><dd>${number(profit)} บาท</dd></div><div class="proto-output-pair"><dt>กำไรต่อไร่</dt><dd>${number(rai > 0 ? profit / rai : 0)} บาท/ไร่</dd></div></dl></div>`;
      }

      function saleSection(cycle, parcel) {
        const button = cycle.status === "harvested" ? "ดูผลที่บันทึกแล้ว" : "บันทึกผลผลิตและการขาย";
        return `<section class="proto-section" aria-label="ผลผลิตและการขาย"><h2 class="proto-section-title">ผลผลิตและการขาย</h2>${saleSummary(cycle, parcel)}${cycle.status === "planted" && currentStage(parcel, cycle).step >= 4 ? `<button class="proto-button proto-button-neutral" data-plan-action="open-sale">${button}</button>` : ""}</section>`;
      }

      function rotationOptions(parcel, cycle) {
        const plan = cycle.plan || draftFor(parcel, cycle);
        const item = app.logic.comparePlan(plan.variety || parcel.varietyId, plan[plan.selected || "A"], waterFor(parcel), app.data.riskWindows, app.data, historyMap(parcel));
        const nextDate = app.logic.defaultPlanStarts(app.logic.addDays(item.stages.harvest, 30)).A;
        const options = app.data.rotationOptions.map((option) => {
          const result = app.logic.rotationFits(item.stages.harvest, nextDate, option, waterFor(parcel));
          return `<div class="proto-rotation-option"><div class="proto-rotation-head"><strong>${esc(option.name)} · ${option.days} วัน</strong><span class="proto-status-pill ${result.fits ? "proto-tag-ok" : "proto-tag-pending"}">${result.fits ? "มีช่วงเวลาพอ" : "ช่วงเวลาไม่พอ"}</span></div><span class="proto-rotation-summary">ว่าง ${number(result.gapDays)} วันหลังหักเตรียมแปลง · น้ำ: ${result.waterOk ? "พอ" : "ต้องยืนยัน"}</span><span class="proto-small">ต้องยืนยันก่อน: ผู้รับซื้อ, น้ำปลายฤดู</span></div>`;
        }).join("");
        return `<section class="proto-section" aria-label="พืชหมุนเวียน"><div class="proto-section-heading"><h2 class="proto-section-title">พืชหมุนเวียน</h2><button class="proto-button proto-button-neutral" data-plan-action="rotation">ดูพืชที่เหมาะ</button></div><p class="proto-hint">ตรวจช่วงว่างหลังเก็บเกี่ยวและความพร้อมของน้ำ</p></section>`;
      }

      function pastCycles(cycle) {
        const history = (cycle.history || []).slice().reverse();
        if (!history.length) return `<p class="proto-empty">ยังไม่มีรอบปลูกก่อนหน้า</p>`;
        return `<div class="proto-past-cycles">${history.map((item) => {
          const crop = item.plan?.crop || item.crop || "rice";
          const harvest = item.harvest || {};
          const summary = harvest.yieldKg ? `${number(harvest.yieldKg)} กก. · ขาย ${number(harvest.soldKg)} กก. · กำไร ${number((Number(harvest.soldKg || 0) * Number(harvest.priceBahtPerTon || 0) / 1000) - Number(harvest.actualCostBaht || 0))} บาท` : "ยังไม่มีผลผลิตที่บันทึก";
          return `<article class="proto-past-cycle"><strong>${esc(item.label || app.logic.seasonLabel(crop, item.plantedDate || item.completedAt || today()))} · ${cropName(crop)}</strong><span>${esc(item.plantedDate ? `ปลูก ${thaiDate(item.plantedDate)}` : "ไม่ระบุวันปลูก")}${item.completedAt ? ` · เก็บเกี่ยว ${esc(thaiDate(item.completedAt))}` : ""}</span><small>${summary}</small></article>`;
        }).join("")}</div>`;
      }

      function renderList(target) {
        host = target;
        bind();
        const rows = parcels().map((parcel) => {
          const cycle = cycleFor(parcel);
          const current = currentStage(parcel, cycle);
          const action = actionFor(parcel, cycle, current);
          const needs = ["confirmWater", "confirmPlanting", "recordSale"].includes(action.id);
          const status = action.id === "confirmWater" ? "ต้องยืนยันน้ำ"
            : action.id === "confirmPlanting" ? "ต้องยืนยันวันปลูก"
              : action.id === "recordSale" ? "ถึงช่วงเก็บเกี่ยว"
                : cycle.status === "planted" ? `${labelForStage(parcel, cycle, current.step)} · วันที่ ${number(Math.max(1, Math.floor((today() - app.logic.asDate(cycle.plantedDate)) / 86400000)))}`
                  : cycle.status === "harvested" ? "เก็บเกี่ยวแล้ว"
                    : cycle.status === "planned" ? "วางแผนปลูกแล้ว" : "กำลังวางแผน";
          return { parcel, needs, status };
        });
        const ordered = app.parcels.orderParcelList(rows);
        const content = ordered.length ? ordered.map(({ parcel, status }) => `<button class="proto-plan-list-row" data-plan-parcel="${esc(parcel.id)}"><span class="proto-plan-list-icon">${app.icon("parcels")}</span><span class="proto-plan-list-copy"><strong>${esc(parcel.name)}</strong><small>${esc(cropName(cycleFor(parcel).plan?.crop || parcel.crop))} · ${esc(parcel.areaText)}</small></span><span class="proto-status-pill ${status.startsWith("ต้อง") || status.startsWith("ถึง") ? "proto-tag-pending" : "proto-tag-neutral"}">${esc(status)}</span></button>`).join("") : `<div class="proto-empty-state"><h2>ยังไม่มีแปลง</h2><p>เจ้าหน้าที่หรือลูกหลานช่วยวาดแปลงบนแผนที่ได้</p><button class="proto-button proto-button-primary" data-plan-action="draw-parcel">วาดแปลงบนแผนที่</button></div>`;
        target.innerHTML = `<div class="proto-pane"><section class="proto-section" aria-label="แปลงของฉัน"><h2 class="proto-section-title">แปลงของฉัน</h2><div class="proto-plan-list">${content}</div></section></div>`;
      }

      function renderParcel(target, id) {
        host = target;
        bind();
        const parcel = parcelById(id);
        if (!parcel) return renderList(target);
        const cycle = cycleFor(parcel);
        const current = currentStage(parcel, cycle);
        const action = actionFor(parcel, cycle, current);
        const alerts = alertsFor(parcel, cycle);
        const stage = labelForStage(parcel, cycle, current.step);
        const season = app.logic.seasonLabel(cycle.plan?.crop || parcel.crop, cycle.plantedDate || cycle.plan?.[cycle.plan?.selected || "A"] || state().defaultPlan.A);
        const activities = activitiesSection(cycle);
        target.innerHTML = `<div class="proto-pane proto-plan-page"><header class="proto-plan-page-header"><button class="proto-plan-back" data-plan-action="back-list" aria-label="กลับไปแปลงของฉัน">${app.icon("undo")}</button><div><h2>${esc(parcel.name)}</h2><p>${esc(season)} · ${esc(STATUS[cycle.status] || "กำลังวางแผน")}</p></div></header>
          ${renderNowAction(parcel, cycle, current, action)}
          ${renderAlerts(parcel, alerts)}
          ${renderRain(parcel)}

          ${planSection(parcel, cycle)}

          ${activities}
          ${saleSection(cycle, parcel)}
          ${rotationOptions(parcel, cycle)}
          <section class="proto-section" aria-label="รอบปลูกก่อนหน้า"><h2 class="proto-section-title">รอบปลูกก่อนหน้า</h2>${pastCycles(cycle)}</section>
          <p class="proto-footer">ข้อมูลสาธิต · บันทึกในเครื่องนี้เท่านั้น</p></div>`;
      }

      function openAlert(id) {
        const parcel = parcelById(state().selectedParcelId);
        const cycle = cycleFor(parcel);
        const alert = alertsFor(parcel, cycle).find((item) => item.id === id);
        if (!alert) return;
        const item = (state().alertDelivery[parcel.id] || []).find((row) => row.alertId === id);
        if (item && item.status === "sent") {
          item.status = "read";
          item.readAt = dateIso(today());
        } else if (!item) {
          state().alertDelivery[parcel.id] = state().alertDelivery[parcel.id] || [];
          state().alertDelivery[parcel.id].push({ alertId: id, status: "read", sentAt: dateIso(today()), readAt: dateIso(today()) });
        }
        cycle.alerts = cycle.alerts || {};
        cycle.alerts[id] = { ...(cycle.alerts[id] || {}), opened: true, sentAt: cycle.alerts[id]?.sentAt || dateIso(today()) };
        app.save();
        const body = `<h3 class="proto-section-title">${esc(alert.title)}</h3><dl class="proto-detail-list"><div class="proto-detail-pair"><dt>เหตุการณ์</dt><dd>${esc(alert.title)}</dd></div><div class="proto-detail-pair"><dt>ช่วงเวลา</dt><dd>${esc(alert.period)}</dd></div><div class="proto-detail-pair"><dt>เหตุผล</dt><dd>${esc(alert.reason)}</dd></div><div class="proto-detail-pair"><dt>แหล่งข้อมูล</dt><dd>${esc(alert.source)}</dd></div><div class="proto-detail-pair"><dt>ควรตรวจอะไร</dt><dd>${esc(alert.action)}</dd></div></dl><p class="proto-hint">เกณฑ์สาธิต v0.1 · ข้อมูลสาธิต</p><div class="proto-plan-alert-buttons"><button class="proto-button proto-button-neutral" data-plan-action="alert-snooze" data-alert-id="${esc(id)}">เตือนอีกครั้ง 3 วัน</button><button class="proto-button proto-button-primary" data-plan-action="alert-done" data-alert-id="${esc(id)}">ทำแล้ว</button></div>`;
        app.openOverlay("รายละเอียดคำเตือน", body, { footer: "" });
      }

      function respondAlert(id, response) {
        const parcel = parcelById(state().selectedParcelId);
        const cycle = cycleFor(parcel);
        const row = (state().alertDelivery[parcel.id] || []).find((item) => item.alertId === id);
        if (row) {
          row.status = "responded";
          row.response = response;
          row.respondedAt = dateIso(today());
        }
        cycle.alerts = cycle.alerts || {};
        const current = cycle.alerts[id] || {};
        cycle.alerts[id] = { ...current, sentAt: current.sentAt || dateIso(today()), respondedAt: dateIso(today()), response, ...(response === "ทำแล้ว" ? { doneAt: dateIso(today()) } : { snoozedUntil: dateIso(app.logic.addDays(today(), 3)) }) };
        app.closeOverlay();
        saving = false;
        app.save();
        app.render();
        app.showToast(response === "ทำแล้ว" ? "บันทึกว่าทำแล้ว" : "เตือนอีกครั้งใน 3 วัน");
      }

      function openPlanting(parcel, cycle) {
        const plan = cycle.plan;
        const value = plan?.[plan.selected || "A"] || dateIso(today());
        const body = `<label class="proto-field">วันที่ปลูกจริง<input type="date" name="actualPlantDate" value="${esc(value)}"></label><p class="proto-hint">วันที่นี้ใช้คำนวณระยะปลูกและคำเตือน</p>`;
        app.openOverlay("ยืนยันวันปลูกจริง", body, { kind: "dialog", footer: `<button class="proto-button proto-button-primary" data-plan-action="confirm-planting-submit">ยืนยันวันปลูก</button>` });
      }

      function savePlanting() {
        const parcel = parcelById(state().selectedParcelId);
        const cycle = cycleFor(parcel);
        const value = document.querySelector('.proto-overlay input[name="actualPlantDate"]')?.value;
        if (!value) return app.showToast("กรุณาเลือกวันที่ปลูกจริง");
        const result = app.logic.transition(cycle, "confirmPlanting", { plantedDate: value }, today());
        if (!result.changed) return app.showToast("สถานะรอบปลูกเปลี่ยนไปแล้ว");
        const stages = app.logic.computeStages(cycle.plan?.variety || parcel.varietyId, value, app.data);
        result.cycle.harvestDate = dateIso(stages.harvest);
        parcelState(parcel).cycle = result.cycle;
        app.closeOverlay();
        saving = false;
        app.save();
        app.render();
        app.showToast("บันทึกวันปลูกจริงแล้ว (ข้อมูลสาธิต)");
      }

      function openActivity() {
        saving = false;
        const todayValue = dateIso(today());
        const types = app.data.activityTypes.map((item) => `<label class="proto-activity-choice"><input type="radio" name="activityType" value="${esc(item.id)}"><span class="proto-row-icon">${app.icon(item.icon === "water" ? "drop" : item.icon)}</span><strong>${esc(item.label)}</strong></label>`).join("");
        const body = `<fieldset class="proto-fieldset"><legend>เลือกงานที่ทำ</legend><div class="proto-activity-choices">${types}</div></fieldset><label class="proto-field">วันที่ทำ<input type="date" name="activityDate" value="${esc(todayValue)}"></label><label class="proto-field">หมายเหตุ (ไม่บังคับ)<textarea name="activityNote" rows="2"></textarea></label><label class="proto-field">ค่าใช้จ่าย (บาท · ไม่บังคับ)<input type="number" min="0" step="1" name="activityCost"></label>`;
        app.openOverlay("บันทึกงานในแปลง", body, { footer: `<button class="proto-button proto-button-primary" data-plan-action="save-activity">บันทึกงาน</button>` });
      }

      function saveActivity(button) {
        if (saving) return;
        saving = true;
        button.disabled = true;
        const parcel = parcelById(state().selectedParcelId);
        const cycle = cycleFor(parcel);
        const sheet = document.querySelector(".proto-overlay");
        const result = app.parcels.addActivity(cycle, {
          type: sheet.querySelector('[name="activityType"]:checked')?.value,
          date: sheet.querySelector('[name="activityDate"]')?.value,
          note: sheet.querySelector('[name="activityNote"]')?.value || "",
          costBaht: sheet.querySelector('[name="activityCost"]')?.value || undefined,
        }, today(), app.data.activityTypes);
        if (!result.changed) {
          saving = false;
          button.disabled = false;
          if (result.error) app.showToast(result.error);
          else app.showToast("งานนี้บันทึกแล้ว");
          return;
        }
        parcelState(parcel).cycle = result.cycle;
        protectRapidSecondTap(button);
        app.closeOverlay();
        saving = false;
        app.save();
        app.render();
        app.showToast("บันทึกงานในแปลงแล้ว (ข้อมูลสาธิต)");
      }

      function openSale(parcel, cycle) {
        const estimate = cycle.estimate || app.logic.estimateDefaults(parcel, app.data);
        const unit = "kg";
        const price = Number(estimate.priceBahtPerTon || 0) / 1000;
        const costs = Object.values(estimate.costs || {}).reduce((sum, value) => sum + Number(value || 0), 0);
        const body = `<div class="proto-form-grid"><label class="proto-field">ผลผลิตที่เก็บได้ (กก.)<input type="number" min="0" step="1" name="yieldKg" value="${Math.round(Number(estimate.areaRai || 0) * Number(estimate.yieldKgPerRai || 0))}"></label><label class="proto-field">ขายแล้ว (กก.)<input type="number" min="0" step="1" name="soldKg" value="${Math.round(Number(estimate.areaRai || 0) * Number(estimate.yieldKgPerRai || 0))}"></label><label class="proto-field">หน่วยราคา<select name="priceUnit"><option value="kg">บาท/กก.</option><option value="ton">บาท/ตัน</option></select></label><label class="proto-field">ราคาขาย <span data-plan-price-unit>บาท/กก.</span><input type="number" min="0" step="0.01" name="salePrice" value="${esc(price.toFixed(2))}"></label><label class="proto-field">ผู้ซื้อ (ไม่บังคับ)<input type="text" name="buyer"></label><label class="proto-field">ต้นทุนจริงรวม (บาท)<input type="number" min="0" step="1" name="actualCost" value="${Math.round(costs)}"></label></div><p class="proto-hint">บันทึกในเครื่องนี้เท่านั้น · ข้อมูลสาธิต</p>`;
        app.openOverlay("บันทึกผลผลิตและการขาย", body, { kind: "dialog", footer: `<button class="proto-button proto-button-primary" data-plan-action="record-harvest-submit">บันทึกผลผลิตและการขาย</button>` });
      }

      function recordSale(button) {
        if (saving) return;
        saving = true;
        button.disabled = true;
        const parcel = parcelById(state().selectedParcelId);
        const cycle = cycleFor(parcel);
        const sheet = document.querySelector(".proto-overlay");
        const value = (name) => sheet.querySelector(`[name="${name}"]`)?.value || "";
        const result = app.logic.transition(cycle, "recordHarvest", { yieldKg: value("yieldKg"), soldKg: value("soldKg"), priceUnit: value("priceUnit"), price: value("salePrice"), buyer: value("buyer"), actualCostBaht: value("actualCost") }, today());
        if (!result.changed) {
          saving = false;
          button.disabled = false;
          return app.showToast("ผลผลิตของรอบนี้บันทึกแล้ว");
        }
        parcelState(parcel).cycle = result.cycle;
        protectRapidSecondTap(button);
        app.closeOverlay();
        saving = false;
        app.save();
        app.render();
        app.showToast("บันทึกผลผลิตและการขายแล้ว (ข้อมูลสาธิต)");
      }

      function openRotation(parcel, cycle) {
        const plan = cycle.plan || draftFor(parcel, cycle);
        const choice = app.logic.comparePlan(plan.variety || parcel.varietyId, plan[plan.selected || "A"], waterFor(parcel), app.data.riskWindows, app.data, historyMap(parcel));
        const nextDate = app.logic.defaultPlanStarts(app.logic.addDays(choice.stages.harvest, 30)).A;
        const body = app.data.rotationOptions.map((option) => {
          const result = app.logic.rotationFits(choice.stages.harvest, nextDate, option, waterFor(parcel));
          return `<div class="proto-rotation-option"><div class="proto-rotation-head"><strong>${esc(option.name)} · ${option.days} วัน</strong><span class="proto-status-pill ${result.fits ? "proto-tag-ok" : "proto-tag-pending"}">${result.fits ? "มีช่วงเวลาพอ" : "ช่วงเวลาไม่พอ"}</span></div><span class="proto-rotation-summary">ว่าง ${number(result.gapDays)} วันหลังหักเตรียมแปลง · น้ำ: ${result.waterOk ? "พอ" : "ต้องยืนยัน"}</span><span class="proto-small">ต้องยืนยันก่อน: ผู้รับซื้อ, น้ำปลายฤดู</span></div>`;
        }).join("");
        app.openOverlay("พืชหมุนเวียนหลังรอบหลัก", `${body}<p class="proto-hint">เกณฑ์สาธิต v0.1 · ข้อมูลสาธิต</p>`);
      }

      function savePlan(parcel) {
        const cycle = cycleFor(parcel);
        const plan = clone(draftFor(parcel, cycle));
        if (!plan.crop || !plan.variety || !plan.method || !plan.A || !plan.B) return app.showToast("เลือกพืช พันธุ์ วิธีปลูก และช่วงปลูกให้ครบ");
        const result = app.logic.transition(cycle, "savePlan", { plan }, today());
        if (!result.changed) return app.showToast("รอบปลูกนี้ยังบันทึกแผนไม่ได้");
        if (!cycle.plan || cycle.plan.crop !== plan.crop) {
          const commodityId = plan.crop === "maize" ? "maize_feed" : parcel.commodityId || "rice_jasmine";
          result.cycle.estimate = app.logic.estimateDefaults({ ...parcel, crop: plan.crop, commodityId }, app.data);
        }
        parcelState(parcel).cycle = result.cycle;
        drafts.delete(parcel.id);
        showAlternatives = false;
        app.save();
        app.render();
        app.showToast("บันทึกแผนปลูกแล้ว (ข้อมูลสาธิต)");
      }

      function onChange(event) {
        const target = event.target;
        if (!host || !target.matches("[data-plan-input]")) return;
        const input = target.dataset.planInput;
        const parcel = parcelById(state().selectedParcelId);
        if (!parcel) return;
        const plan = draftFor(parcel);
        if (input === "crop") {
          plan.crop = target.value;
          const next = Object.entries(app.data.varieties).find(([, variety]) => variety.crop === plan.crop && (plan.crop === "rice" || variety.type !== "photoperiod"));
          plan.variety = next?.[0] || parcel.varietyId;
          plan.method = plan.crop === "maize" ? "หยอดเมล็ด" : "นาดำ";
          plan.maizeType = plan.crop === "maize" ? "feed" : undefined;
        } else if (input === "variety") plan.variety = target.value;
        else if (input === "method") plan.method = target.value;
        else if (input === "maize-type") plan.maizeType = target.value;
        else if (input === "plan-date") plan[target.dataset.planKey] = target.value;
        else if (input === "selected-plan") plan.selected = target.value;
        app.render();
      }

      function onClick(event) {
        const action = event.target.closest?.("[data-plan-action]");
        if (!action) return;
        if (host && !host.contains(action) && !action.closest(".proto-overlay")) return;
        const name = action.dataset.planAction;
        const parcel = parcelById(state().selectedParcelId);
        const cycle = parcel ? cycleFor(parcel) : null;
        event.preventDefault();
        if (name === "toggle-alternatives") { showAlternatives = !showAlternatives; return; }
        if (name === "show-alternatives") { showAlternatives = !showAlternatives; app.render(); if (showAlternatives) host?.querySelector(".proto-plan-alternatives")?.scrollIntoView({ block: "nearest" }); return; }
        if (name === "back-list") { drafts.delete(parcel?.id); app.go("#plan"); return; }
        if (name === "draw-parcel") { app.go("#map/draw"); return; }
        if (!parcel || !cycle) return;
        if (name === "next-action") {
          const current = currentStage(parcel, cycle);
          const next = actionFor(parcel, cycle, current);
          if (next.id === "confirmWater") return app.openWaterSheet();
          if (next.id === "choosePlan") { host.querySelector('[data-plan-section="plan"]')?.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
          if (next.id === "confirmPlanting") return openPlanting(parcel, cycle);
          if (next.id === "logActivity") return openActivity();
          if (next.id === "recordSale") return openSale(parcel, cycle);
          if (next.id === "newCycle") {
            const result = app.logic.transition(cycle, "startNewCycle", {}, today());
            if (!result.changed) return app.showToast("เริ่มรอบใหม่ได้หลังบันทึกผลผลิต");
            parcelState(parcel).cycle = result.cycle;
            drafts.delete(parcel.id);
            app.save(); app.render(); app.showToast("เริ่มรอบใหม่แล้ว (ข้อมูลสาธิต)");
          }
          return;
        }
        if (name === "confirm-water") return app.openWaterSheet();
        if (name === "use-window") return savePlan(parcel);
        if (name === "edit-plan") { showAlternatives = true; return app.render(); }
        if (name === "alert-detail") return openAlert(action.dataset.alertId);
        if (name === "alert-done") return respondAlert(action.dataset.alertId, "ทำแล้ว");
        if (name === "alert-snooze") return respondAlert(action.dataset.alertId, "เตือนอีกครั้ง");
        if (name === "toggle-alert-history") { historyOpen = !historyOpen; app.render(); return; }
        if (name === "add-activity") return openActivity();
        if (name === "save-activity") return saveActivity(action);
        if (name === "open-sale") return openSale(parcel, cycle);
        if (name === "record-harvest-submit") return recordSale(action);
        if (name === "confirm-planting-submit") return savePlanting();
        if (name === "rotation") return openRotation(parcel, cycle);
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
