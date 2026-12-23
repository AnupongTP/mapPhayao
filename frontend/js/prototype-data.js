(function (root, factory) {
  "use strict";
  const data = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = data;
  if (root) root.ProtoData = data;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  return Object.freeze({
    varieties: {
      kdml105: { name: "ขาวดอกมะลิ 105", crop: "rice", commodity: "rice_jasmine", type: "photoperiod", source: "กรมการข้าว (คลังความรู้เรื่องข้าว)", sourceUrl: "https://rkb.ricethailand.go.th/" },
      nan59: { name: "น่าน 59", crop: "rice", commodity: "rice_glutinous", type: "photoperiod", flowerFrom: "10-05", flowerTo: "10-16", harvestFrom: "11-01", harvestTo: "11-20", source: "สวทช. ยืนยันว่าไวแสง · วันเกี่ยวจากร้านเมล็ดพันธุ์", sourceUrl: "https://www.nstda.or.th/archives/rice-development/" },
      rd_maejo2: { name: "กข-แม่โจ้ 2", crop: "rice", commodity: "rice_glutinous", type: "fi" + "xed", flowerDays: 108, harvestDays: 138, dry: { flowerDays: 116, harvestDays: 146 }, source: "มหาวิทยาลัยแม่โจ้", sourceUrl: "https://researchex.mju.ac.th/dbplant/index.php/crops/rice/item/oryza-sativa" },
      spt1: { name: "สันป่าตอง 1", crop: "rice", commodity: "rice_glutinous", type: "fi" + "xed", flowerDays: 103, harvestDays: 133, harvestRange: [130, 135], source: "กรมการข้าว", sourceUrl: "https://newwebs2.ricethailand.go.th/upload/doc/7664/1674706268.pdf" },
      phs2: { name: "พิษณุโลก 2", crop: "rice", commodity: "rice_white", type: "fi" + "xed", flowerDays: 95, harvestDays: 125, unverified: true, source: "ค่าประมาณ" },
      ns3: { name: "นครสวรรค์ 3", crop: "maize", type: "fi" + "xed", flowerDays: 55, harvestDays: 115, unverified: true, source: "ค่าประมาณ" },
      ns5: { name: "นครสวรรค์ 5", crop: "maize", type: "fi" + "xed", flowerDays: 47, harvestDays: 98, harvestRange: [95, 100], source: "วารสารแก่นเกษตร", sourceUrl: "https://li01.tci-thaijo.org/index.php/agkasetkaj/article/view/254919" },
    },
    riskWindows: [
      { id: "dry-spell", from: { m: 6, d: 20 }, to: { m: 7, d: 15 }, label: "ฝนทิ้งช่วง", years: 5 },
      { id: "rain-end", from: { m: 10, d: 15 }, to: { m: 11, d: 10 }, label: "ฝนหมด", years: 4 },
    ],
    forecast: { text: "ฝนน้อยกว่าปกติ 7 วันข้างหน้า", source: "พยากรณ์ · ตัวอย่าง" },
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
    forecastDemo: [{ mm: 0.4, pct: 20 }, { mm: 0, pct: 10 }, { mm: 1.2, pct: 30 }, { mm: 0.6, pct: 25 }, { mm: 0, pct: 5 }, { mm: 0, pct: 5 }, { mm: 0.8, pct: 20 }],
    prices: {
      rice_jasmine: { label: "ข้าวเปลือกหอมมะลิ", unit: "บาท/ตัน", moisture: "ความชื้น 15%", series: [14500, 14600, 14800, 15000, 15100, 15300, 15400, 15500, 15600, 15700, 15800, 16000] },
      rice_white: { label: "ข้าวเปลือกเจ้า", unit: "บาท/ตัน", moisture: "ความชื้น 15%", series: [9200, 9250, 9300, 9350, 9400, 9450, 9500, 9550, 9600, 9650, 9700, 9750] },
      rice_glutinous: { label: "ข้าวเปลือกเหนียว", unit: "บาท/ตัน", moisture: "ความชื้น 15%", series: [10800, 10900, 11000, 11200, 11300, 11400, 11500, 11600, 11700, 11800, 11900, 12000] },
      maize_feed: { label: "ข้าวโพดเลี้ยงสัตว์", unit: "บาท/ตัน", moisture: "ความชื้น 14.5%", series: [9300, 9400, 9500, 9550, 9600, 9700, 9800, 9850, 9900, 10000, 10100, 10200] },
    },
    aiScripts: {
      questions: ["ควรปลูกช่วงไหนดี", "ใบเหลืองเป็นหย่อม ๆ", "ต้องเตรียมน้ำเท่าไร", "ขายที่ไหนดี"],
      answers: {
        "ควรปลูกช่วงไหนดี": "{crop}พันธุ์ {variety} ({plan}) ให้เลือกวันที่ออกดอกหรือออกไหมไม่ตรงช่วงฝนขาด ตอนนี้เรื่องน้ำ: {water} ถ้ามีน้ำสำรองจะเลือกวันปลูกได้กว้างขึ้น ถามเจ้าหน้าที่เกษตรก่อนตัดสินใจ",
        "ใบเหลืองเป็นหย่อม ๆ": "{crop}พันธุ์ {variety} ใบเหลืองได้หลายสาเหตุ เช่น ขาดน้ำหรือขาดปุ๋ย ({plan} น้ำ: {water}) เริ่มเหลืองหลังใส่ปุ๋ย หรือหลังฝนขาดช่วง",
        "ต้องเตรียมน้ำเท่าไร": "{crop}พันธุ์ {variety} ({plan}) ดูก่อนว่ามีน้ำอะไรใช้ได้ และน้ำส่งมาทุกกี่วัน ตอนนี้เรื่องน้ำ: {water}",
        "ขายที่ไหนดี": "{crop}พันธุ์ {variety} ({plan}) ถามราคาหลายที่ก่อนขาย และถามว่าหักความชื้นเท่าไร ตอนนี้ยังไม่มีรายชื่อจุดรับซื้อข้าวในหน้านี้",
      },
      confidence: "คำตอบตัวอย่าง · ไม่ใช่คำแนะนำจากผู้เชี่ยวชาญ",
      sources: ["คำตอบเขียนไว้เป็นตัวอย่าง"],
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
