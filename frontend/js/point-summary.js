// Short cards of the point result, the parcel result and a saved parcel. Full tables stay in a folded section below them.
// A result never waits for the nearby data, and an optional card without data is left out.
(function (window) {
  const document = window.document;
  const TEXT = { title: "สรุปจุดนี้", loading: "กำลังโหลด", estimate: "ค่าประมาณ", showOnMap: "ดูบนแผนที่", failed: "โหลดไม่ได้ตอนนี้",
    noData: "ไม่มีข้อมูล", unchecked: "ตรวจสอบไม่ได้", notFound: "ไม่พบ", notFilled: "ยังไม่ได้ระบุ", details: "ข้อมูลเพิ่มเติม" };
  const SUITABILITY_LABELS = { S1: "เหมาะสมมาก", S2: "เหมาะสมปานกลาง", S3: "เหมาะสมน้อย", N: "ไม่เหมาะสม" };
  const MOISTURE_LABELS = { DRY: "แห้งกว่าปกติ", NORMAL: "ปกติ", WET: "ชื้นกว่าปกติ" };
  // Highest pH of each class.
  const PH_CLASSES = [
    [4.5, "กรดรุนแรงมาก"], [5, "กรดจัดมาก"], [5.5, "กรดจัด"], [6, "กรดปานกลาง"], [6.5, "กรดเล็กน้อย"],
    [7.3, "เป็นกลาง"], [7.8, "ด่างเล็กน้อย"], [8.4, "ด่างปานกลาง"], [9, "ด่างจัด"], [Infinity, "ด่างจัดมาก"],
  ];
  const SOURCES = { moisture: "ความชื้นดิน: NASA POWER", soil: "ดิน: กรมพัฒนาที่ดิน", ph: "ดิน: กรมพัฒนาที่ดิน",
    reservoir: "น้ำในอ่าง: กรมชลประทาน ผ่าน ThaiWater", source: "แหล่งน้ำ: ฐานข้อมูลแหล่งน้ำพะเยา" };

  // Glyph rules: docs/design-system-icons.md (24x24 mask, white = solid, black = cut-out).
  const line = (color, width) => `fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`;
  const GLYPHS = {
    moisture: `<path d="M12 1.8s5.6 5.6 5.6 9.5a5.6 5.6 0 01-11.2 0C6.4 7.4 12 1.8 12 1.8z" fill="#fff"/><path d="M9.2 11.4a2.9 2.9 0 002.5 2.7" ${line("#000", 1.7)}/>`
      + `<path d="M3.5 20.6h17" ${line("#fff", 3)}/>`,
    ph: `<path d="M9.8 3.5v6L4.6 18.2a2 2 0 001.7 3h11.4a2 2 0 001.7-3L14.2 9.5v-6z" fill="#fff" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>`
      + `<path d="M8 3h8" ${line("#fff", 2.6)}/><path d="M8.6 14.5h6.8" ${line("#000", 1.8)}/><circle cx="10.4" cy="18" r="1.2" fill="#000"/><circle cx="14" cy="17.6" r="1" fill="#000"/>`,
    reservoir: `<path d="M3 5.5V16a4.5 4.5 0 004.5 4.5h9A4.5 4.5 0 0021 16V5.5" ${line("#fff", 2.8)}/>`
      + `<path d="M6 11.2c2-2.2 4-2.2 6 0s4 2.2 6 0V15.5a2.3 2.3 0 01-2.3 2.3H8.3A2.3 2.3 0 016 15.5z" fill="#fff"/>`,
    rice: `<path d="M6 21.4C6.2 13 9 6.6 17.2 4.4" ${line("#fff", 2.2)}/>`
      + [[18.6, 6.6, -20], [15, 9.4, -14], [11.8, 13.2, -10], [12.6, 4.2, 58], [8.6, 7, 40], [5.4, 11, 22]]
        .map(([x, y, turn]) => `<ellipse cx="${x}" cy="${y}" rx="1.9" ry="3.3" transform="rotate(${turn} ${x} ${y})" fill="#fff"/>`).join(""),
    maize: `<path d="M12 2.2c3 0 4.8 3.2 4.8 7.6S15 18 12 18s-4.8-3.8-4.8-8.2S9 2.2 12 2.2z" fill="#fff"/>`
      + `<path d="M10.3 4.5v9M13.7 4.5v9M7.5 7h9M7.3 10.2h9.4" ${line("#000", 1.1)}/>`
      + `<path d="M3.6 9.6c5 .8 8 4.6 8.4 12.2-5.6-.6-9-5-8.4-12.2zM20.4 9.6c-5 .8-8 4.6-8.4 12.2 5.6-.6 9-5 8.4-12.2z" fill="#fff" stroke="#000" stroke-width="1.2"/>`,
    // House standing in water.
    flood: `<path d="M12 3L3.8 9.8h2V15h12.4V9.8h2z" fill="#fff" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 10.4V15" ${line("#000", 2.6)}/>`
      + `<path d="M2.8 19.8c2.3-2.4 4.6-2.4 6.9 0s4.6 2.4 6.9 0c1.5-1.5 3-2.1 4.6-1.6" ${line("#fff", 2.8)}/>`,
    // Sun over cracked ground.
    drought: `<circle cx="12" cy="7" r="3.4" fill="#fff"/><path d="M12 1.4v.4M5.8 7h.4M17.8 7h.4M7.7 2.7l.3.3M16.3 2.7l-.3.3" ${line("#fff", 2)}/>`
      + `<rect x="2.5" y="13" width="19" height="8.6" rx="2.4" fill="#fff"/><path d="M8 13l1.5 3.2-2 2.2 1 3.2M9.5 16.2l5 .8 1.7-4M14.5 17l1.2 4.6" ${line("#000", 1.5)}/>`,
    source: ["6", "12", "18"].map((y) => `<path d="M2.8 ${y}c2.3-2.6 4.6-2.6 6.9 0s4.6 2.6 6.9 0c1.5-1.7 3-2.3 4.6-1.7" ${line("#fff", 3)}/>`).join(""),
    weather: `<circle cx="8.4" cy="7.8" r="3.7" fill="#fff"/><path d="M8.4 1.8v.6M2.4 7.8H3M4.1 3.5l.5.5M12.7 3.5l-.5.5" ${line("#fff", 2)}/>`
      + `<path d="M8 17.2a3.9 3.9 0 01-.3-7.8 5 5 0 019.5 1A3.5 3.5 0 0117.5 17.2z" fill="#fff" stroke="#000" stroke-width="1.6"/>`
      + `<path d="M8.8 19.4l-.7 2M13 19.4l-.7 2M17.2 19.4l-.7 2" ${line("#fff", 2.2)}/>`,
    crops: `<path d="M4 20.5h16" ${line("#fff", 3)}/><path d="M12 20V10" ${line("#fff", 2.6)}/><path d="M12 12.5C6.8 12.7 4.2 10 4 5.5c5.2-.2 7.9 2.4 8 7zM12 10.5c0-4 2.4-6.6 8-6.5 0 4.5-2.6 7-8 6.5z" fill="#fff"/>`,
    crop: `<path d="M12 13V7.5" ${line("#fff", 2.2)}/><path d="M12 8.6C7.8 8.8 5.8 6.6 5.6 3c4.2-.2 6.3 1.9 6.4 5.6zM12 7.4c0-3 1.9-4.9 5.6-4.8 0 3.2-1.9 5-5.6 4.8z" fill="#fff"/>`
      + `<rect x="2.5" y="12.6" width="19" height="9" rx="2.6" fill="#fff"/><circle cx="7.2" cy="16" r="1.3" fill="#000"/><circle cx="12.3" cy="18.4" r="1.3" fill="#000"/><circle cx="17" cy="15.8" r="1.3" fill="#000"/>`,
    date: `<rect x="3" y="4.5" width="18" height="16.5" rx="3.4" fill="#fff"/><path d="M8 2.8v3.4M16 2.8v3.4" ${line("#fff", 2.6)}/><path d="M4 9.6h16" ${line("#000", 1.8)}/>`
      + `<path d="M8.6 15l2.5 2.4 4.3-4.4" ${line("#000", 2.2)}/>`,
    // Parcel boundary with its corner points.
    area: `<path d="M5 6.5L18.5 4.5 19.5 18 6.5 19.5z" fill="#fff" fill-opacity=".45" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/>`
      + [[5, 6.5], [18.5, 4.5], [19.5, 18], [6.5, 19.5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#fff"/>`).join(""),
    water: `<path d="M12 2s7 7.2 7 12.4a7 7 0 01-14 0C5 9.2 12 2 12 2z" fill="#fff"/><path d="M8.4 14.6a3.7 3.7 0 003.2 3.5" ${line("#000", 2)}/>`,
    note: `<rect x="4" y="3" width="16" height="18" rx="3.2" fill="#fff"/><path d="M8 8.5h8M8 12.5h8M8 16.5h4.5" ${line("#000", 2)}/>`,
    // Soil layers under a sprout.
    soil: `<path d="M12 9.5V5" ${line("#fff", 2.2)}/><path d="M12 6.4C9 6.6 7.4 5 7.2 2.2c3-.2 4.7 1.4 4.8 4.2zM12 6.4c0-2.6 1.6-4.2 4.8-4.2 0 2.8-1.8 4.2-4.8 4.2z" fill="#fff"/>`
      + `<rect x="2.5" y="10" width="19" height="11.6" rx="2.6" fill="#fff"/><path d="M3 14.2c3-1.4 6 1.4 9 0s6-1.4 9 0" ${line("#000", 1.6)}/><circle cx="8" cy="18" r="1.2" fill="#000"/><circle cx="15.5" cy="18.2" r="1.2" fill="#000"/>`,
    pin: `<path d="M12 22s-7.5-6.4-7.5-12a7.5 7.5 0 0115 0c0 5.6-7.5 12-7.5 12z" fill="#fff"/><circle cx="12" cy="9.8" r="3" fill="#000"/>`,
    navigate: `<path d="M20.4 3.6L14.2 20l-3.1-7.1L4 9.8z" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>`,
  };

  const isNumber = (value) => typeof value === "number" && Number.isFinite(value);
  const toNumber = (value) => (value === null || value === undefined || value === "" ? NaN : Number(value));
  const clampPercent = (value) => Math.min(100, Math.max(0, Math.round(value)));

  // A number and its unit stay on one line.
  const together = (text) => text.replace(/ /g, "\u00a0");
  const kilometres = (metres) => (metres >= 1000 ? `${(metres / 1000).toFixed(1)} กม.` : `${Math.round(metres)} ม.`);

  function navigationUrl(lat, lng) {
    if (!isNumber(lat) || !isNumber(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  }

  function phCard(soil) {
    if (!isNumber(soil?.surfacePhWater)) return null;
    const ph = Math.round(soil.surfacePhWater * 10) / 10;
    const [, label] = PH_CLASSES.find(([highest]) => ph <= highest);
    return { value: ph.toFixed(1), note: `${label} · ${TEXT.estimate}`, level: clampPercent((ph / 14) * 100) };
  }

  function soilCard(drainage, depth) {
    const words = (value) => String(value ?? "").replace(/^ไม่มีข้อมูล.*/, "").trim();
    const drain = words(drainage) && window.MapFormatters.formatDrainage(words(drainage));
    const [deep] = words(depth).split(",");
    if (!drain && !deep) return null;
    return { value: drain || `ดิน${deep}`, note: drain && deep ? `ดิน${deep}` : undefined, text: true };
  }

  function moistureCard(data) {
    const moisture = data?.soilMoisture;
    if (moisture?.status !== "AVAILABLE" || !isNumber(moisture.percent)) return null;
    return {
      value: [`${moisture.percent}%`, MOISTURE_LABELS[moisture.level]].filter(Boolean).join(" "),
      note: TEXT.estimate,
      level: clampPercent(moisture.percent),
    };
  }

  function mapTarget(title, note, lat, lng, kind, label) {
    return navigationUrl(lat, lng) ? { title, note, lat, lng, kind, label } : undefined;
  }

  function reservoirCard(data) {
    const reservoir = data?.reservoir;
    if (reservoir?.status !== "AVAILABLE" || !isNumber(reservoir.percentFull)) return null;
    const value = `${Math.round(reservoir.percentFull)}%`;
    const distance = isNumber(reservoir.distanceKm) ? together(`${reservoir.distanceKm} กม.`) : "";
    return {
      value,
      note: [reservoir.name, distance].filter(Boolean).join(" · "),
      level: clampPercent(reservoir.percentFull),
      target: mapTarget(reservoir.name || "อ่างเก็บน้ำ", [`น้ำ ${value}`, distance].filter(Boolean).join(" · "), reservoir.lat, reservoir.lng, "reservoir", "อ่างเก็บน้ำ"),
    };
  }

  function sourceCard(source) {
    if (source?.status !== "AVAILABLE" || !isNumber(source.distanceM)) return null;
    const { name, type, lat, lng, distanceM } = source;
    const distance = together(kilometres(distanceM));
    return {
      value: distance,
      note: !name || name.includes(type) ? name || type : `${type} · ${name}`,
      target: mapTarget(name || type, `${type} · ${distance}`, lat, lng, "source", type),
    };
  }

  function suitabilityBadge(level) {
    return { text: level, className: SUITABILITY_LABELS[level] ? `status-${level.toLowerCase()}` : "status-no-coverage" };
  }

  // A parcel can hold several classes: the largest one speaks for it, with its share.
  function cropRow(name, suitability) {
    const share = (item) => toNumber(item.percentOfParcel) || 0;
    const items = Array.isArray(suitability?.classes) ? suitability.classes.slice().sort((left, right) => share(right) - share(left)) : [];
    const main = items[0] || suitability;
    if (!main?.class) return { name, label: TEXT.noData };
    const label = main.label || SUITABILITY_LABELS[main.class] || main.class;
    const percent = items.length ? Math.round(share(main)) : 100;
    return { name, label: percent > 0 && percent < 100 ? `${label} ${together(`${percent}% ของแปลง`)}` : label, badge: suitabilityBadge(main.class) };
  }

  function cropsCard(source, cropType) {
    const rows = [cropRow("ข้าว", source?.riceLandSuitability), cropRow("ข้าวโพด", source?.maizeLandSuitability)];
    if (String(cropType || "").trim().toLowerCase() === "maize") rows.reverse();
    return { rows, wide: true };
  }

  // "Not found", "outside the data" and "could not be checked" must never look the same.
  const hazardFound = (years, note) => ({ value: `พบ ${years} ปี`, warning: true, note });

  function pointHazardCard(hazard, scope, countKey) {
    if (hazard?.status === "none_detected") return { value: TEXT.notFound, note: scope };
    if (hazard?.status === "no_coverage") return { value: TEXT.noData, muted: true };
    if (hazard?.status !== "detected") return { value: TEXT.unchecked, muted: true };
    if (hazard.yearsDetected?.length) return hazardFound(hazard.yearsDetected.length, scope);
    const count = Number(hazard[countKey]);
    return { value: count > 0 ? `พบ ${count} ครั้ง` : "พบ", warning: true, note: scope };
  }

  function parcelFloodCard(flood) {
    if (!flood) return { value: TEXT.unchecked, muted: true };
    if (flood.found) {
      const percent = Math.min(100, toNumber(flood.affectedPercent));
      return hazardFound(flood.yearsDetected?.length || Number(flood.frequency) || 0,
        isNumber(percent) ? `${percent > 0 && percent < 1 ? "น้อยกว่า 1" : Math.round(percent)}% ของแปลง` : "10 ปีล่าสุด");
    }
    // Without a data period there was nothing to look in.
    return flood.startYear ? { value: TEXT.notFound, note: "10 ปีล่าสุด" } : { value: TEXT.noData, muted: true };
  }

  function parcelDroughtCard(drought) {
    if (!drought) return { value: TEXT.unchecked, muted: true };
    const tambons = (drought.tambons || []).map((item) => ({ name: item.tambon, years: new Set(item.yearsDetected || []).size }));
    if (!tambons.length) return { value: TEXT.noData, muted: true };
    const worst = tambons.reduce((most, item) => (item.years > most.years ? item : most));
    const note = tambons.length > 1 && worst.name ? `ตำบล${worst.name}` : "ระดับตำบล";
    return worst.years ? hazardFound(worst.years, note) : { value: TEXT.notFound, note: "ระดับตำบล" };
  }

  function weatherCard(weather) {
    const temperature = toNumber(weather?.temperatureC);
    if (weather?.status !== "AVAILABLE" || !isNumber(temperature)) return { value: TEXT.failed, muted: true };
    const rain = toNumber(weather.nextHourPrecipitationProbabilityPercent);
    return { value: `${Math.round(temperature * 10) / 10} °C`, note: isNumber(rain) ? `โอกาสฝน ${clampPercent(rain)}%` : undefined };
  }

  // An odd card before a full-width card, or at the end, would leave a hole.
  function layout(entries) {
    const cards = entries.filter(([, , content]) => content).map(([id, title, content]) => ({ id, title, ...content }));
    const narrow = cards.filter((card) => !card.wide);
    if (narrow.length % 2) narrow.at(-1).wide = true;
    return cards;
  }

  // Point: someone is choosing a place, so risks come right after suitability.
  // Parcel: it is already planted, so today's weather comes first.
  const ORDER = {
    point: ["crops", "flood", "drought", "source", "reservoir", "weather", "moisture", "soil", "ph"],
    parcel: ["crops", "weather", "moisture", "source", "reservoir", "flood", "drought", "soil", "ph"],
  };
  const TITLES = { crops: "เหมาะปลูกอะไร", flood: "น้ำท่วมซ้ำซาก", drought: "แล้งซ้ำซาก", source: "แหล่งน้ำใกล้สุด",
    reservoir: "น้ำในอ่างใกล้สุด", weather: "อากาศ", moisture: "ความชื้นดิน", soil: "ดิน", ph: "ค่ากรด-ด่าง (pH)" };

  function buildCards(source, nearby, { parcel = false, cropType } = {}) {
    const waiting = nearby.state === "loading" ? { value: TEXT.loading, loading: true } : null;
    const pointHazards = source?.hazardHistory || {};
    const parcelHazards = source?.historicalHazards || {};
    const mainSoil = source?.soilSummary?.items?.[0];
    const content = {
      crops: cropsCard(source, cropType),
      flood: parcel ? parcelFloodCard(parcelHazards.floodRecurrence)
        : pointHazardCard(pointHazards.floodRecurrence, "10 ปีล่าสุด", "frequency"),
      drought: parcel ? parcelDroughtCard(parcelHazards.droughtRecurrence)
        : pointHazardCard(pointHazards.droughtRecurrence, "ระดับตำบล", "totalOccurrences"),
      source: sourceCard(nearby.data?.waterSource),
      reservoir: waiting || reservoirCard(nearby.data),
      weather: weatherCard(source?.weather),
      moisture: waiting || moistureCard(nearby.data),
      soil: parcel ? soilCard(mainSoil?.drainage, mainSoil?.effectiveDepth)
        : soilCard(source?.soil?.drainageDescriptionThai, source?.soil?.depthDescriptionThai),
      ph: parcel ? null : phCard(source?.soil),
    };
    return layout(ORDER[parcel ? "parcel" : "point"].map((id) => [id, TITLES[id], content[id]]));
  }

  function savedCards(parcel, formatters) {
    const text = (value) => String(value ?? "").trim();
    const filled = (value, note) => ({ ...(value ? { value } : { value: TEXT.notFilled, muted: true }), note, text: true });
    const date = formatters.formatThaiDateOnly(parcel?.plantingDate);
    const area = toNumber(parcel?.areaSqm);
    const rai = toNumber(parcel?.areaRai);
    const variety = text(parcel?.riceVariety);
    const note = text(parcel?.note);
    const water = parcel?.waterSources?.length ? window.MapParcelWater.format(parcel) : "";
    return layout([
      ["crop", "พืชที่ปลูก", filled(text(parcel?.cropType) && formatters.getCropTypeLabel(parcel.cropType),
        variety ? `พันธุ์ ${variety}` : `พันธุ์: ${TEXT.notFilled}`)],
      ["date", "วันที่ปลูก", filled(date !== "—" && date)],
      ["area", "พื้นที่", filled(isNumber(area) && formatters.formatThaiLandArea(area), isNumber(rai) ? `(${formatters.formatAreaRai(rai)})` : undefined)],
      ["water", "การใช้น้ำ", { ...filled(water), wide: water.length > 30 }],
      ["note", "หมายเหตุ", note && { note, wide: true }],
    ]);
  }

  // ---- Elements ----------------------------------------------------------

  function element(tagName, className, text) {
    const node = document.createElement(tagName);
    node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  let maskCounter = 0;

  function withIcon(node, name, text) {
    const id = `point-summary-mask-${++maskCounter}`;
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    Object.entries({ class: "ui-icon", "data-icon": name, viewBox: "0 0 24 24", "aria-hidden": "true", focusable: "false" })
      .forEach(([attribute, value]) => icon.setAttribute(attribute, value));
    icon.innerHTML = `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">${GLYPHS[name]}</mask>`
      + `<rect width="24" height="24" fill="currentColor" mask="url(#${id})"/>`;
    node.append(icon, element("span", "", text));
    return node;
  }

  function createMapButton(card, origin) {
    const button = withIcon(element("button", "panel-button secondary point-summary-map"), "pin", TEXT.showOnMap);
    button.type = "button";
    button.setAttribute("aria-label", `${TEXT.showOnMap}: ${card.target.title}`);
    button.addEventListener("click", () => window.MapResultView.show(card.target, origin));
    return button;
  }

  function createCropRow(row) {
    const node = element("div", "point-summary-crop");
    node.append(element("span", "point-summary-crop-name", row.name));
    if (row.badge) node.append(element("span", `parcel-suitability-badge ${row.badge.className}`, row.badge.text));
    node.append(element("span", `point-summary-crop-label${row.badge ? "" : " is-empty"}`, row.label));
    return node;
  }

  function createCard(card, origin) {
    const states = { "is-loading": card.loading, "is-wide": card.wide, "is-muted": card.muted, "is-warning": card.warning, "is-text": card.text };
    const node = element("article", ["point-summary-card", ...Object.keys(states).filter((name) => states[name])].join(" "));
    node.setAttribute("data-card", card.id);
    node.append(withIcon(element("h4", "point-summary-name"), card.id, card.title));
    if (card.value) node.append(element("p", "point-summary-value", card.value));
    if (card.level !== undefined) {
      // The number is already written above, so the bar is decoration.
      const bar = element("div", "point-summary-bar");
      bar.setAttribute("aria-hidden", "true");
      const level = element("span", "");
      level.style.width = `${card.level}%`;
      bar.append(level);
      node.append(bar);
    }
    if (card.rows) node.append(...card.rows.map(createCropRow));
    if (card.note || card.target) {
      const footer = element("div", "point-summary-footer");
      if (card.note) footer.append(element("p", "point-summary-note", card.note));
      if (card.target) footer.append(createMapButton(card, origin));
      node.append(footer);
    }
    return node;
  }

  function createGrid(cards, origin) {
    const grid = element("div", "point-summary-grid");
    grid.append(...cards.map((card) => createCard(card, origin)));
    return grid;
  }

  // Folded section for the full tables.
  function createDetails() {
    const details = element("details", "result-details");
    const summary = element("summary", "result-details-toggle");
    summary.append(element("span", "", TEXT.details), window.MapUiIcons.create("chevron-down"));
    details.append(summary);
    return details;
  }

  // Every source once, in one place: the folded section.
  function sourceLines(source, cards) {
    const crops = [source?.riceLandSuitability, source?.maizeLandSuitability].find((item) => item?.class || item?.classes?.length);
    const updated = window.MapFormatters?.formatThaiDateTime(source?.weather?.updatedAt);
    const hasWeather = source?.weather?.status === "AVAILABLE";
    return [...new Set([
      crops && `ความเหมาะสมของที่ดิน: ${crops.sourceName || "กรมพัฒนาที่ดิน"}`,
      "น้ำท่วมและภัยแล้ง: GISTDA",
      hasWeather && `อากาศ: ${source.weather.source || "Open-Meteo"}${updated && updated !== "—" ? ` (อัปเดต ${updated})` : ""}`,
      ...cards.filter((card) => !card.loading).map((card) => SOURCES[card.id]),
    ].filter(Boolean))];
  }

  function render({ section, sources, options }, entry) {
    const cards = buildCards(entry.source, entry.nearby, options);
    section.replaceChildren(createGrid(cards, entry.point));
    sources.textContent = sourceLines(entry.source, cards).join("\n");
  }

  // ---- One request per result --------------------------------------------

  // Every section belongs to its own result, so a late answer cannot reach another one.
  let current = null;

  function load(source, point) {
    if (current?.source === source) return current;
    current?.controller.abort();
    const entry = { source, point, controller: new window.AbortController(), nearby: { state: "loading" }, views: new Set() };
    current = entry;
    const finish = (nearby) => {
      entry.nearby = nearby;
      // A failure is not kept: opening the result again tries once more.
      if (nearby.state === "failed" && current === entry) current = null;
      entry.views.forEach((view) => render(view, entry));
    };
    if (!isNumber(point?.latitude) || !isNumber(point?.longitude)) {
      finish({ state: "failed" });
      return entry;
    }
    window.MapApi.getExploreNearby(point.latitude, point.longitude, { signal: entry.controller.signal }).then(
      (data) => finish(data && data.success !== false ? { state: "ok", data } : { state: "failed" }),
      () => finish({ state: "failed" }),
    );
    return entry;
  }

  function create(source, options = {}) {
    if (!source || source.found === false) return null;
    const section = element("section", "point-summary");
    section.setAttribute("aria-label", options.parcel ? "สรุปแปลงนี้" : TEXT.title);
    const entry = load(source, options.parcel ? source.representativePoint : source.clickedPoint);
    const view = { section, sources: element("p", "point-summary-sources"), options };
    entry.views.add(view);
    render(view, entry);
    return view;
  }

  window.MapPointSummary = { buildCards, create, createDetails, createGrid, navigationUrl, savedCards, withIcon };
})(window);
