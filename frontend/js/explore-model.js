// Explore panel texts: turns the two API answers into nine cards. No DOM and no network here.
(function (root) {
  const LOADING = "กำลังโหลด";
  const FAILED = "โหลดไม่ได้ตอนนี้";
  const EMPTY = "ไม่มีข้อมูลจุดนี้";
  const ASK_OWNER = "ควรสอบถามผู้ดูแลก่อนใช้น้ำ";
  const LAND_SOURCE = "กรมพัฒนาที่ดิน";
  const STREAM_SOURCE = "ชั้นข้อมูลแม่น้ำและลำห้วยในระบบ";
  const MONTHS = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  const SUITABILITY_LABELS = { S1: "เหมาะสมมาก", S2: "เหมาะสมปานกลาง", S3: "เหมาะสมน้อย", N: "ไม่เหมาะสม" };
  const MOISTURE_LABELS = { DRY: "แห้งกว่าปกติ", NORMAL: "ปกติ", WET: "ชื้นกว่าปกติ" };
  const CARDS = [
    { id: "rice", title: "ปลูกข้าว", group: "report", source: LAND_SOURCE },
    { id: "maize", title: "ปลูกข้าวโพด", group: "report", source: LAND_SOURCE },
    { id: "soil", title: "ดิน", group: "report", source: LAND_SOURCE },
    { id: "moisture", title: "ความชื้นดิน", group: "nearby", source: "NASA POWER" },
    { id: "weather", title: "อากาศ", group: "report", source: "WeatherAPI" },
    { id: "hazard", title: "น้ำท่วม/แล้งซ้ำซาก", group: "report", source: "GISTDA" },
    { id: "reservoir", title: "น้ำในอ่างใกล้สุด", group: "nearby", source: "กรมชลประทาน ผ่าน ThaiWater" },
    { id: "water", title: "แหล่งน้ำเพื่อการเกษตรใกล้สุด", group: "report", source: STREAM_SOURCE },
    { id: "price", title: "ราคาข้าว/ข้าวโพด", group: "nearby", source: "สศก." },
  ];

  const isNumber = (value) => typeof value === "number" && Number.isFinite(value);
  const failed = () => ({ state: "failed", value: FAILED });
  const empty = (lines) => ({ state: "empty", value: EMPTY, lines });
  const formatNumber = (value) => Math.round(value).toLocaleString("en-US");
  const oneDecimal = (value) => String(Math.round(value * 10) / 10);

  function formatDate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?/.exec(String(value || ""));
    const month = match && MONTHS[Number(match[2]) - 1];
    if (!month) return null;
    return `${Number(match[3])} ${month} ${Number(match[1]) + 543}${match[4] ? ` ${match[4]}\u00a0น.` : ""}`;
  }

  function dateLine(value) {
    const date = formatDate(value);
    return date ? `ข้อมูล ${date}` : null;
  }

  function navigationUrl(lat, lng) {
    if (!isNumber(lat) || !isNumber(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  }

  function mapPoint(kind, group, title, lines) {
    if (group?.status !== "AVAILABLE" || !navigationUrl(group.lat, group.lng)) return null;
    return { kind, lat: group.lat, lng: group.lng, title, lines: lines.filter(Boolean) };
  }

  function suitability(item) {
    if (!item?.class) return empty();
    const year = Number(item.sourceYear);
    const yearText = year > 0 ? ` (ปี ${year < 2400 ? year + 543 : year})` : "";
    return {
      value: item.label || SUITABILITY_LABELS[item.class] || item.class,
      lines: [`ชั้น ${item.class}`],
      source: `${item.sourceName || LAND_SOURCE}${yearText}`,
    };
  }

  function hazardText(item) {
    if (item?.status === "detected") {
      const years = item.yearsDetected?.length || item.frequency;
      return years ? `${years} ปี` : "พบ";
    }
    if (item?.status === "none_detected") return "ไม่พบ";
    return item?.status === "no_coverage" ? EMPTY : FAILED;
  }

  function periodLine(name, item) {
    const { startYear, endYear, totalYears } = item?.dataPeriod || {};
    if (!startYear || !endYear) return null;
    const total = totalYears ? ` (${totalYears} ปี)` : "";
    return `ข้อมูล${name} พ.ศ. ${startYear + 543}–${endYear + 543}${total}`;
  }

  function priceWeek(price) {
    return `สัปดาห์ที่ ${price.week} ${MONTHS[price.month - 1] || ""} ${price.yearTh}`;
  }

  const builders = {
    rice: (report) => suitability(report.riceLandSuitability),
    maize: (report) => suitability(report.maizeLandSuitability),

    soil({ soil }) {
      if (!isNumber(soil?.surfacePhWater)) return empty([soil?.soilNameThai]);
      return {
        value: `pH ${soil.surfacePhWater.toFixed(1)}`,
        lines: [soil.soilNameThai, "ค่าตัวแทนของชุดดิน ไม่ใช่ค่าที่วัดจุดนี้"],
      };
    },

    moisture({ soilMoisture }) {
      const level = MOISTURE_LABELS[soilMoisture.level];
      return {
        value: level || `${soilMoisture.percent}%`,
        lines: [
          level && `ความชื้น ${soilMoisture.percent}%`,
          level ? "ค่าประมาณพื้นที่กว้าง เทียบ 12 เดือน" : "ค่าประมาณพื้นที่กว้าง",
          dateLine(soilMoisture.asOf),
        ],
      };
    },

    weather({ weather }) {
      if (weather?.status === "OUTSIDE_SERVICE_AREA") return empty();
      if (weather?.status !== "AVAILABLE" || !isNumber(weather.temperatureC)) return failed();
      const rain = weather.nextHourPrecipitationProbabilityPercent;
      return {
        value: `${oneDecimal(weather.temperatureC)}°C`,
        lines: [isNumber(rain) && `โอกาสฝนชั่วโมงหน้า ${rain}%`, dateLine(weather.updatedAt)],
        source: weather.source,
      };
    },

    hazard({ hazardHistory }) {
      const flood = hazardHistory?.floodRecurrence;
      const drought = hazardHistory?.droughtRecurrence;
      const texts = [hazardText(flood), hazardText(drought)];
      if (texts.every((text) => text === FAILED)) return failed();
      if (texts.every((text) => text === EMPTY)) return empty();
      return {
        value: `ท่วม ${texts[0]} · แล้ง ${texts[1]}`,
        lines: [periodLine("น้ำท่วม", flood), periodLine("ภัยแล้ง", drought), "ภัยแล้งเป็นข้อมูลระดับตำบล"],
        needsRetry: texts.includes(FAILED),
      };
    },

    reservoir({ reservoir }) {
      const percent = Math.round(reservoir.percentFull);
      const distance = `ห่าง ${reservoir.distanceKm} กม. (เส้นตรง)`;
      const date = dateLine(reservoir.asOf);
      return {
        value: `${percent}%`,
        lines: [reservoir.name, distance, date, "ไม่ได้แปลว่าส่งน้ำถึงจุดนี้"],
        point: mapPoint("reservoir", reservoir, reservoir.name, [`น้ำ ${percent}% ของความจุ`, date, distance]),
      };
    },

    water({ water }, nearby) {
      const stream = water?.nearestStream;
      if (!stream) return empty();
      const type = stream.streamType || "";
      const title = stream.streamName || type || "ไม่ทราบชื่อแหล่งน้ำ";
      const distance = !isNumber(stream.distanceM) ? null : stream.distanceM < 1000
        ? `ห่าง ${Math.round(stream.distanceM)} ม.` : `ห่าง ${oneDecimal(stream.distanceM / 1000)} กม.`;
      // "ไม่ตลอดปี" contains "ตลอดปี", so the negative form is checked first.
      const season = type.includes("ไม่ตลอดปี") ? "มีน้ำไม่ตลอดปี" : type.includes("ตลอดปี") ? "มีน้ำตลอดปี" : null;
      const typeLine = stream.streamName ? type : null;
      const popupSeason = season && !type.includes(season) ? season : null;
      const sameSource = isNumber(stream.id) && nearby?.waterPoint?.id === stream.id;
      return {
        value: title,
        lines: [distance, season, ASK_OWNER],
        point: sameSource ? mapPoint("water", nearby.waterPoint, title,
          [typeLine, popupSeason, distance, "จุดที่ใกล้ที่สุดของแหล่งน้ำ", ASK_OWNER]) : null,
      };
    },

    price({ prices }) {
      const items = [
        ["ข้าวเปลือกหอมมะลิ", prices.riceJasmine],
        ["ข้าวเปลือกเจ้า", prices.riceWhite],
        ["ข้าวโพดเลี้ยงสัตว์", prices.maizeFeed],
      ].filter(([, price]) => isNumber(price?.value));
      if (!items.length) return empty();
      const [[name, first], ...others] = items;
      const week = priceWeek(first);
      return {
        value: `${formatNumber(first.value)} บาท/ตัน`,
        lines: [
          name,
          ...others.map(([label, price]) => `${label} ${formatNumber(price.value)}` +
            (priceWeek(price) === week ? "" : ` (${priceWeek(price)})`)),
          "ราคาเฉลี่ยทั้งประเทศ",
          week,
        ],
      };
    },
  };

  const NEARBY_KEYS = { moisture: "soilMoisture", reservoir: "reservoir", price: "prices" };
  const LOCAL_CARDS = new Set(["rice", "maize", "soil", "water"]);

  // An "ok" answer without a readable body counts as failed.
  function normalize(input) {
    const state = input?.state === "ok" && !input.data ? "failed" : input?.state || "loading";
    return { state, data: state === "ok" ? input.data : null };
  }

  function buildCard({ id, title, group, source }, inputs, localFailed) {
    const input = inputs[group];
    const nearbyKey = NEARBY_KEYS[id];
    let content;
    if (input.state === "loading") content = { state: "loading", value: LOADING };
    else if (input.state === "failed" || (localFailed && LOCAL_CARDS.has(id))) content = failed();
    else if (nearbyKey) {
      const status = input.data[nearbyKey]?.status;
      if (status === "DISABLED") return null;
      content = status === "AVAILABLE" ? builders[id](input.data) : status === "NO_DATA" ? empty() : failed();
    } else content = builders[id](input.data, inputs.nearby.data);
    const state = content.state || "ok";
    return {
      card: {
        id, title, state,
        value: content.value,
        lines: (content.lines || []).filter(Boolean),
        source: content.source || (nearbyKey && input.data?.[nearbyKey]?.source) || source,
        point: content.point || null,
      },
      failedGroup: state === "failed" || content.needsRetry ? group : null,
    };
  }

  function buildSummary(place, report, cards) {
    const text = (id) => cards.find((card) => card.id === id && card.state === "ok")?.value;
    const rice = text("rice");
    return [report?.location?.tambon ? `ต.${report.location.tambon}` : place, text("weather"), rice && `ข้าว ${rice}`]
      .filter(Boolean).join(" · ");
  }

  function buildView({ report, nearby } = {}) {
    const inputs = { report: normalize(report), nearby: normalize(nearby) };
    const data = inputs.report.data;
    // The report also answers found:false when its own database query failed.
    const localFailed = Boolean(data?.partialErrors?.some((item) => item?.code === "SUITABILITY_UNAVAILABLE"));
    const location = data?.location || {};
    const place = [["ต.", location.tambon], ["อ.", location.amphoe], ["จ.", location.province]]
      .filter(([, name]) => name).map(([prefix, name]) => prefix + name).join(" ") || "จุดที่เลือก";
    if (data && data.found === false && !localFailed) {
      return { outside: true, place, summary: place, cards: [], failedGroups: [] };
    }
    const built = CARDS.map((definition) => buildCard(definition, inputs, localFailed)).filter(Boolean);
    const cards = built.map(({ card }) => card);
    return {
      outside: false,
      place,
      summary: buildSummary(place, data, cards),
      cards,
      failedGroups: ["report", "nearby"].filter((group) => built.some(({ failedGroup }) => failedGroup === group)),
    };
  }

  const api = { buildView, navigationUrl };
  root.MapExploreModel = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
