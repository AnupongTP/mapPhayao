(function (root, factory) {
  "use strict";
  const data = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = data;
  if (root) root.ProtoData = data;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const feature = (type, coordinates, properties = {}) => ({ type: "Feature", properties, geometry: { type, coordinates } });
  const collection = (features) => ({ type: "FeatureCollection", features });
  const fields = (west, south, east, north, properties = {}) => feature("Polygon", [[
    [west, south], [east, south], [east, north], [west, north], [west, south],
  ]], properties);

  return Object.freeze({
    parcels: [
      {
        id: "p1", name: "แปลงนาบ้านสันป่าม่วง", crop: "rice", varietyId: "kdml105",
        areaRai: 6.25, areaText: "6 ไร่ 1 งาน", polygon: [[19.10145, 99.86835], [19.10150, 99.86920], [19.10085, 99.86935], [19.10050, 99.86880], [19.10070, 99.86830]],
        facts: { soil: "ดินร่วน", drainage: "ระบายช้า", irrigation: "อาศัยน้ำฝน", limits: [] },
        soil: { series: "ชุดดินพะเยา", drainage: "ระบายน้ำค่อนข้างเลว", suitability: "เหมาะสมปานกลาง" }, floodYears5: "ไม่พบพื้นที่น้ำท่วมซ้ำซากในข้อมูลสาธิต",
        water: { sources: ["rain", "surface"], other: "", confirmed: false, access: "unsure", fromMonth: null, toMonth: null, limits: "", confirmedBy: null, confirmedAt: null },
        initialStatus: "planning", method: "นาดำ", commodityId: "rice_jasmine",
      },
      {
        id: "p2", name: "แปลงข้าวโพดดอยหลวง", crop: "maize", maizeType: "feed", varietyId: "ns3",
        areaRai: 8, areaText: "8 ไร่", polygon: [[19.13160, 99.95140], [19.13165, 99.95255], [19.13050, 99.95270], [19.13040, 99.95150], [19.13100, 99.95120]],
        facts: { soil: "ดินเหนียว", drainage: "ระบายดี", irrigation: "ไม่ทราบ", limits: [] },
        soil: { series: "ชุดดินเชียงราย", drainage: "ระบายน้ำดี", suitability: "เหมาะสมปานกลาง" }, floodYears5: "ไม่พบพื้นที่น้ำท่วมซ้ำซากในข้อมูลสาธิต",
        water: { sources: ["rain"], other: "", confirmed: true, access: "no", fromMonth: null, toMonth: null, limits: "ไม่มีน้ำเสริม", confirmedBy: { role: "เกษตรกร", name: "ผู้ใช้ตัวอย่าง" }, confirmedAt: "ข้อมูลสาธิต" },
        initialStatus: "planning", method: "หยอดเมล็ด", commodityId: "maize_feed",
      },
      {
        id: "p3", name: "แปลงนาชลประทานแม่ต๋ำ", crop: "rice", varietyId: "rd_maejo2",
        areaRai: 4.5, areaText: "4 ไร่ 2 งาน", polygon: [[19.10305, 99.86985], [19.10300, 99.87060], [19.10235, 99.87065], [19.10230, 99.86990]],
        facts: { soil: "ดินร่วนปนทราย", drainage: "ระบายดี", irrigation: "คลองชลประทาน", limits: [] },
        soil: { series: "ชุดดินแม่สาย", drainage: "ระบายน้ำเลว", suitability: "เหมาะสมปานกลาง" }, floodYears5: "น้ำท่วม 1 ปี จากข้อมูลสาธิต",
        water: { sources: ["irrigation"], other: "", confirmed: true, access: "yes", fromMonth: 6, toMonth: 11, limits: "รอบส่งน้ำ 7 วัน", confirmedBy: { role: "เจ้าหน้าที่เกษตร", name: "ผู้ยืนยันตัวอย่าง" }, confirmedAt: "ข้อมูลสาธิต" },
        initialStatus: "planted", plantedDaysAgo: 40, method: "นาดำ", commodityId: "rice_jasmine",
        seedActivities: [
          { id: "p3-activity-1", type: "fertilizer", date: "2026-11-20", note: "ใส่ปุ๋ยครั้งที่ 1", costBaht: 800, createdAt: "2026-11-20T03:00:00.000Z" },
          { id: "p3-activity-2", type: "water", date: "2026-11-24", note: "รับน้ำรอบชลประทาน", createdAt: "2026-11-24T03:00:00.000Z" },
        ],
        seedPastCycles: [
          {
            status: "harvested", label: "นาปี 2568", plantedDate: "2025-06-18",
            plan: { crop: "rice", variety: "rd_maejo2", method: "นาดำ", selected: "A", A: "2025-06-15", B: "2025-07-01" },
            harvest: { yieldKg: 3600, soldKg: 3400, priceBahtPerTon: 14500, priceUnit: "ton", buyer: "สหกรณ์การเกษตร", actualCostBaht: 18500, recordedAt: "2025-11-25" },
            completedAt: "2025-11-25", activities: [],
          },
        ],
      },
    ],
    varieties: {
      kdml105: { name: "ขาวดอกมะลิ 105", crop: "rice", type: "photoperiod", source: "กรมการข้าว (Rice Knowledge Bank)", sourceUrl: "https://rkb.ricethailand.go.th/" },
      rd_maejo2: { name: "กข-แม่โจ้ 2", crop: "rice", type: "fi" + "xed", flowerDays: 90, harvestDays: 120, source: "ค่าตั้งต้น" },
      spt1: { name: "สันป่าตอง 1", crop: "rice", type: "fi" + "xed", flowerDays: 95, harvestDays: 125, source: "ค่าตั้งต้น" },
      phs2: { name: "พิษณุโลก 2", crop: "rice", type: "fi" + "xed", flowerDays: 95, harvestDays: 125, source: "ค่าตั้งต้น" },
      ns3: { name: "นครสวรรค์ 3", crop: "maize", type: "fi" + "xed", flowerDays: 55, harvestDays: 115, source: "กรมวิชาการเกษตร", sourceUrl: "https://www.doa.go.th/" },
      ns5: { name: "นครสวรรค์ 5", crop: "maize", type: "fi" + "xed", flowerDays: 55, harvestDays: 115, source: "ค่าตั้งต้น" },
    },
    riskWindows: [
      { id: "dry-spell", from: { m: 6, d: 20 }, to: { m: 7, d: 15 }, label: "ฝนทิ้งช่วง", years: 5 },
      { id: "rain-end", from: { m: 10, d: 15 }, to: { m: 11, d: 10 }, label: "ฝนหมด", years: 4 },
    ],
    forecast: { text: "ฝนน้อยกว่าปกติ 7 วันข้างหน้า", source: "พยากรณ์ · ข้อมูลสาธิต" },
    factChoices: {
      soil: { label: "ชนิดดิน", choices: ["ไม่ทราบ", "ดินเหนียว", "ดินร่วน", "ดินทราย", "ดินร่วนปนทราย"] },
      drainage: { label: "การระบายน้ำ", choices: ["ไม่ทราบ", "น้ำขังนาน", "ระบายช้า", "ระบายดี"] },
      irrigation: { label: "วิธีให้น้ำ", choices: ["ไม่ทราบ", "อาศัยน้ำฝน", "สูบจากลำห้วยหรือบ่อ", "คลองชลประทาน", "บ่อบาดาล"] },
      limits: { label: "ข้อจำกัด", choices: ["น้ำท่วมบ่อย", "แล้งบ่อย", "ที่ลาดชัน", "เข้าถึงยาก", "ไม่มี"], multiple: true },
    },
    activityTypes: [
      { id: "fertilizer", label: "ใส่ปุ๋ย", icon: "fertilizer" },
      { id: "spray", label: "ฉีดพ่นยา", icon: "spray" },
      { id: "water", label: "ให้น้ำ", icon: "water" },
      { id: "weed", label: "กำจัดวัชพืช", icon: "weed" },
      { id: "other", label: "อื่น ๆ", icon: "more" },
    ],
    survey: {
      levels: [
        { value: 1, label: "ไม่เห็นด้วยมาก" },
        { value: 2, label: "ไม่เห็นด้วย" },
        { value: 3, label: "เฉย ๆ" },
        { value: 4, label: "เห็นด้วย" },
        { value: 5, label: "เห็นด้วยมาก" },
        { value: "na", label: "ยังไม่ได้ใช้ฟังก์ชันนี้" },
      ],
      items: [
        { id: "readable", type: "rating", prompt: "อ่านข้อความบนหน้าจอได้ชัด" },
        { id: "alert-reason", type: "rating", prompt: "เข้าใจเหตุผลของคำเตือน" },
        { id: "find-parcel", type: "rating", prompt: "หาข้อมูลแปลงของตัวเองได้สะดวก" },
        { id: "draw-parcel", type: "rating", prompt: "วาดแปลงบนแผนที่ได้เอง" },
        { id: "plant-date", type: "rating", prompt: "ช่วยตัดสินใจเลือกวันปลูก" },
        { id: "water-rain", type: "rating", prompt: "ข้อมูลน้ำและฝนน่าเชื่อถือ" },
        { id: "price-profit", type: "rating", prompt: "ข้อมูลราคาและกำไรเข้าใจง่าย" },
        { id: "change-plan", type: "text", prompt: "ข้อมูลใดทำให้คุณเปลี่ยนแผน" },
      ],
    },
    drawHelp: [
      "เลื่อนแผนที่ให้เป้ากลางจอตรงมุมแปลง แล้วกดเพิ่มจุด",
      "เพิ่มตามขอบแปลงอย่างน้อย 4 จุดไม่ซ้ำ กดย้อนจุดเพื่อแก้จุดล่าสุดได้",
      "ดูพื้นที่ด้านบน",
      "เมื่อมีอย่างน้อย 4 จุดไม่ซ้ำจึงกดเสร็จสิ้นได้",
      "หลังจบการวาด กรอกรายละเอียดแปลง แล้วกดบันทึก",
    ],
    forecastDemo: [{ mm: 0.4, pct: 20 }, { mm: 0, pct: 10 }, { mm: 1.2, pct: 30 }, { mm: 0.6, pct: 25 }, { mm: 0, pct: 5 }, { mm: 0, pct: 5 }, { mm: 0.8, pct: 20 }],
    prices: {
      rice_jasmine: { label: "ข้าวเปลือกหอมมะลิ", unit: "บาท/ตัน", moisture: "ความชื้น 15%", series: [14500, 14600, 14800, 15000, 15100, 15300, 15400, 15500, 15600, 15700, 15800, 16000] },
      rice_white: { label: "ข้าวเปลือกเจ้า", unit: "บาท/ตัน", moisture: "ความชื้น 15%", series: [9200, 9250, 9300, 9350, 9400, 9450, 9500, 9550, 9600, 9650, 9700, 9750] },
      rice_glutinous: { label: "ข้าวเปลือกเหนียว", unit: "บาท/ตัน", moisture: "ความชื้น 15%", series: [10800, 10900, 11000, 11200, 11300, 11400, 11500, 11600, 11700, 11800, 11900, 12000] },
      maize_feed: { label: "ข้าวโพดเลี้ยงสัตว์", unit: "บาท/ตัน", moisture: "ความชื้น 14.5%", series: [9300, 9400, 9500, 9550, 9600, 9700, 9800, 9850, 9900, 10000, 10100, 10200] },
    },
    buyers: {
      rice_jasmine: [
        { name: "จุดรับซื้อตัวอย่าง ก", price: 16000, verifiedBy: "จนท.เกษตรอำเภอ", verifiedAt: "ข้อมูลสาธิต", verifiedDaysAgo: 2 },
        { name: "จุดรับซื้อตัวอย่าง ข", price: 15700, verifiedBy: "จนท.เกษตรอำเภอ", verifiedAt: "ข้อมูลสาธิต", verifiedDaysAgo: 5 },
      ],
      rice_white: [],
      rice_glutinous: [
        { name: "จุดรับซื้อตัวอย่าง ค", price: 12000, verifiedBy: "จนท.เกษตรอำเภอ", verifiedAt: "ข้อมูลสาธิต", verifiedDaysAgo: 3 },
        { name: "จุดรับซื้อตัวอย่าง ง", price: 11800, verifiedBy: "จนท.เกษตรอำเภอ", verifiedAt: "ข้อมูลสาธิต", verifiedDaysAgo: 6 },
      ],
      maize_feed: [
        { name: "จุดรับซื้อตัวอย่าง จ", price: 10200, verifiedBy: "จนท.เกษตรอำเภอ", verifiedAt: "ข้อมูลสาธิต", verifiedDaysAgo: 4 },
        { name: "จุดรับซื้อตัวอย่าง ฉ", price: 10000, verifiedBy: "จนท.เกษตรอำเภอ", verifiedAt: "ข้อมูลสาธิต", verifiedDaysAgo: 9 },
      ],
    },
    layers: {
      soil: { geojson: collection([
        fields(99.86810, 19.10030, 99.86950, 19.10170, { name: "ชุดดินพะเยา" }),
        fields(99.86960, 19.10210, 99.87085, 19.10330, { name: "ชุดดินแม่ต๋ำ" }),
        fields(99.95095, 19.13015, 99.95290, 19.13190, { name: "ชุดดินเชียงคำ" }),
      ]), legend: [{ color: "#9caf88", label: "ดินร่วน" }, { color: "#d4c59a", label: "ดินเหนียว" }], source: "กรมพัฒนาที่ดิน · 1:25,000 · 2567 · ข้อมูลสาธิต" },
      flood: { geojson: collection([
        fields(99.86800, 19.10025, 99.86955, 19.10145, { name: "น้ำท่วมซ้ำซาก" }),
        fields(99.86970, 19.10225, 99.87080, 19.10320, { name: "น้ำท่วมซ้ำซาก" }),
        fields(99.95105, 19.13035, 99.95275, 19.13180, { name: "น้ำท่วมซ้ำซาก" }),
      ]), legend: [{ color: "#7CB9DE", label: "ท่วมซ้ำซาก" }, { color: "#D9F0FF", label: "พื้นที่เสี่ยง" }], source: "GISTDA · 2567 · ข้อมูลสาธิต" },
      drought: { geojson: collection([
        fields(99.86855, 19.10005, 99.86975, 19.10155, { name: "ภัยแล้ง" }),
        fields(99.86985, 19.10220, 99.87095, 19.10330, { name: "ภัยแล้ง" }),
        fields(99.95130, 19.13020, 99.95295, 19.13185, { name: "ภัยแล้ง" }),
      ]), legend: [{ color: "#e6c875", label: "เสี่ยงแล้ง" }], source: "กรมพัฒนาที่ดิน · 2567 · ข้อมูลสาธิต" },
      rain: { geojson: collection([
        fields(99.86800, 19.10020, 99.86965, 19.10165, { amount: "ฝนน้อย" }),
        fields(99.86975, 19.10215, 99.87090, 19.10325, { amount: "ฝนน้อย" }),
        fields(99.95100, 19.13025, 99.95280, 19.13190, { amount: "ฝนน้อย" }),
      ]), legend: [{ color: "#8ab5a3", label: "ฝนน้อย" }], source: "พยากรณ์ · 7 วัน · ข้อมูลสาธิต" },
      water: { geojson: collection([
        feature("Point", [99.86700, 19.10075], { name: "แหล่งน้ำตัวอย่าง" }),
        feature("LineString", [[99.86705, 19.09850], [99.86700, 19.09920], [99.86695, 19.10020], [99.86710, 19.10120], [99.86700, 19.10230], [99.86705, 19.10360]], { name: "ลำห้วยธรรมชาติ" }),
      ]), legend: [{ color: "#4b9ec2", label: "แหล่งน้ำ" }], source: "ข้อมูลสำรวจจำลอง · 2567 · ข้อมูลสาธิต" },
      detectedFlood: { geojson: collection([
        fields(99.86832, 19.10026, 99.86888, 19.10060, { name: "น้ำท่วมที่ตรวจพบล่าสุด" }),
        fields(99.95105, 19.12990, 99.95155, 19.13035, { name: "น้ำท่วมที่ตรวจพบล่าสุด" }),
      ]), legend: [{ color: "#7CB9DE", label: "ตรวจพบน้ำท่วม" }], source: "ข้อมูลสาธิต · ภาพวันที่ 20 ธ.ค. 2569" },
    },
    aiScripts: {
      questions: ["ควรปลูกช่วงไหนดี", "ใบเหลืองเป็นหย่อม ๆ", "ต้องเตรียมน้ำเท่าไร", "ขายที่ไหนดี"],
      answers: {
        "ควรปลูกช่วงไหนดี": "สำหรับ{crop}พันธุ์{variety} ({plan}) ช่วงออกดอกหรือออกไหมอิงเกณฑ์สาธิต v0.1 โดยมีสถานะน้ำ {water} ควรยืนยันวันปลูกและน้ำสำรองกับเจ้าหน้าที่ก่อน",
        "ใบเหลืองเป็นหย่อม ๆ": "อาการของ{crop}พันธุ์{variety}อาจเกิดได้หลายสาเหตุ เช่น น้ำหรือธาตุอาหาร (แผน {plan}, น้ำ{water}) ขอทราบว่าเริ่มเหลืองหลังใส่ปุ๋ยหรือหลังฝนทิ้งช่วงหรือไม่",
        "ต้องเตรียมน้ำเท่าไร": "สำหรับ{crop}พันธุ์{variety} ({plan}) ควรตรวจแหล่งน้ำที่ใช้ได้จริงและรอบส่งน้ำ ข้อมูลน้ำปัจจุบันคือ {water} ตามเกณฑ์สาธิต v0.1",
        "ขายที่ไหนดี": "ผลผลิต{crop}พันธุ์{variety} ({plan}) ควรเปรียบเทียบราคาจุดรับซื้อใกล้แปลงและเงื่อนไขความชื้นก่อนตัดสินใจ ข้อมูลผู้ซื้อในต้นแบบเป็นข้อมูลสาธิต · สถานะน้ำ {water}",
      },
      confidence: "คำตอบตัวอย่าง · ไม่ใช่คำแนะนำจากผู้เชี่ยวชาญ",
      sources: ["เกณฑ์สาธิต v0.1 · 18 ธ.ค. 2569", "ข้อมูลแปลงตัวอย่าง · 18 ธ.ค. 2569"],
    },
    rotationOptions: [
      { name: "ถั่วเขียว", days: 65, needsWater: false },
      { name: "ข้าวโพดหวาน", days: 70, needsWater: true },
      { name: "ผักอายุสั้น", days: 45, needsWater: true },
    ],
    defaultYield: { rice: 450, maize: 750 },
    defaultCostPerRai: {
      rice: { seed: 300, fertilizer: 900, hiredLabor: 1000, householdLabor: 500, machinery: 1200, water: 100, transport: 225, other: 150 },
      maize: { seed: 1000, fertilizer: 1200, hiredLabor: 600, householdLabor: 400, machinery: 1000, water: 0, transport: 300, other: 150 },
    },
  });
});
