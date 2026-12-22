(function (window, document) {
  'use strict';
  const GLYPHS = Object.freeze({
  "add": "<circle cx=\"12\" cy=\"12\" r=\"9.5\" fill=\"#fff\"/><path d=\"M12 7.5v9M7.5 12h9\" fill=\"none\" stroke=\"#000\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
  "close": "<path d=\"M6.5 6.5l11 11M17.5 6.5l-11 11\" fill=\"none\" stroke=\"#fff\" stroke-width=\"3.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
  "confirm": "<circle cx=\"12\" cy=\"12\" r=\"9.5\" fill=\"#fff\"/><path d=\"M7.6 12.4l3 3 5.8-6.2\" fill=\"none\" stroke=\"#000\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
  "draw": "<path d=\"M3.5 9L11 3.8l7 4.6-1.4 6H5.6z\" fill=\"#fff\" stroke=\"#fff\" stroke-width=\"2\" stroke-linejoin=\"round\"/><path d=\"M19.6 10.4l2 2-7.8 7.8-3 1 1-3z\" fill=\"none\" stroke=\"#000\" stroke-width=\"4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M19.6 10.4l2 2-7.8 7.8-3 1 1-3z\" fill=\"#fff\" stroke=\"#fff\" stroke-width=\"1.2\" stroke-linejoin=\"round\"/>",
  "layers": "<path d=\"M12 3.2l9 5-9 5-9-5z\" fill=\"#fff\" stroke=\"#fff\" stroke-width=\"1.4\" stroke-linejoin=\"round\"/><path d=\"M3 12.6l9 5 9-5\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\".6\"/><path d=\"M3 16.8l9 5 9-5\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\".35\"/>",
  "line": "<path d=\"M4 7.5A3.5 3.5 0 017.5 4h9A3.5 3.5 0 0120 7.5v5a3.5 3.5 0 01-3.5 3.5H11l-5 4v-4.3A3.5 3.5 0 014 12.5z\" fill=\"#fff\"/><circle cx=\"8.6\" cy=\"10\" r=\"1.4\" fill=\"#000\"/><circle cx=\"12\" cy=\"10\" r=\"1.4\" fill=\"#000\"/><circle cx=\"15.4\" cy=\"10\" r=\"1.4\" fill=\"#000\"/>",
  "locate": "<circle cx=\"12\" cy=\"12\" r=\"7.6\" fill=\"#fff\"/><circle cx=\"12\" cy=\"12\" r=\"4.6\" fill=\"#000\"/><circle cx=\"12\" cy=\"12\" r=\"2.4\" fill=\"#fff\"/><path d=\"M12 1.8v3M12 19.2v3M1.8 12h3M19.2 12h3\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
  "pin": "<path d=\"M12 22s-7.5-6.4-7.5-12a7.5 7.5 0 0115 0c0 5.6-7.5 12-7.5 12z\" fill=\"#fff\"/><circle cx=\"12\" cy=\"9.8\" r=\"3\" fill=\"#000\"/>",
  "parcels": "<rect x=\"3.2\" y=\"3.2\" width=\"8\" height=\"8\" rx=\"2.4\" fill=\"#fff\"/><rect x=\"12.8\" y=\"3.2\" width=\"8\" height=\"8\" rx=\"2.4\" fill=\"#fff\" opacity=\".55\"/><rect x=\"3.2\" y=\"12.8\" width=\"8\" height=\"8\" rx=\"2.4\" fill=\"#fff\" opacity=\".55\"/><rect x=\"12.8\" y=\"12.8\" width=\"8\" height=\"8\" rx=\"2.4\" fill=\"#fff\"/>",
  "map": "<path d=\"M3 6.2l5.6-2.4 6.8 2.4L21 3.8v14l-5.6 2.4-6.8-2.4L3 20.2z\" fill=\"#fff\" stroke=\"#fff\" stroke-width=\"1.4\" stroke-linejoin=\"round\"/><path d=\"M8.6 4.4v13.4M15.4 6.6V20\" fill=\"none\" stroke=\"#000\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
  "save": "<rect x=\"3.5\" y=\"3.5\" width=\"17\" height=\"17\" rx=\"4.6\" fill=\"#fff\"/><path d=\"M8 12.3l2.9 2.9 5.3-5.6\" fill=\"none\" stroke=\"#000\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
  "undo": "<path d=\"M8 9h7.5a4.8 4.8 0 010 9.6H10\" fill=\"none\" stroke=\"#fff\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M9.2 4.2L3.8 9l5.4 4.8z\" fill=\"#fff\" stroke=\"#fff\" stroke-width=\"1.4\" stroke-linejoin=\"round\"/>",
  "redo": "<path d=\"M19.5 12A7.5 7.5 0 1 1 16.4 5.9\" fill=\"none\" stroke=\"#fff\" stroke-width=\"3\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M20.5 3.6v6.6h-6.6z\" fill=\"#fff\" stroke=\"#fff\" stroke-width=\"1.4\" stroke-linejoin=\"round\"/>",
  "trash": "<rect x=\"4\" y=\"4.6\" width=\"16\" height=\"3.2\" rx=\"1.6\" fill=\"#fff\"/><rect x=\"9.5\" y=\"2.6\" width=\"5\" height=\"3\" rx=\"1\" fill=\"#fff\"/><path d=\"M5.8 9.2h12.4l-1.1 10.3a2.2 2.2 0 01-2.2 2H9.1a2.2 2.2 0 01-2.2-2z\" fill=\"#fff\"/><path d=\"M10 12.4v5.4M14 12.4v5.4\" fill=\"none\" stroke=\"#000\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
  "chart": "<rect x=\"3.5\" y=\"12\" width=\"4.6\" height=\"8.5\" rx=\"1.8\" fill=\"#fff\"/><rect x=\"9.7\" y=\"4\" width=\"4.6\" height=\"16.5\" rx=\"1.8\" fill=\"#fff\"/><rect x=\"15.9\" y=\"8.5\" width=\"4.6\" height=\"12\" rx=\"1.8\" fill=\"#fff\"/>",
  "info": "<circle cx=\"12\" cy=\"12\" r=\"9.5\" fill=\"#fff\"/><circle cx=\"12\" cy=\"7.8\" r=\"1.5\" fill=\"#000\"/><path d=\"M12 11.2v5.6\" fill=\"none\" stroke=\"#000\" stroke-width=\"2.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
  "folder": "<path d=\"M3 7a2.5 2.5 0 012.5-2.5h4l2 2.2h7A2.5 2.5 0 0121 9.2v8.3a2.5 2.5 0 01-2.5 2.5h-13A2.5 2.5 0 013 17.5z\" fill=\"#fff\"/><path d=\"M3.8 10.6h16.4\" fill=\"none\" stroke=\"#000\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
  "user": "<circle cx=\"12\" cy=\"7.8\" r=\"4.1\" fill=\"#fff\"/><path d=\"M4.2 19.1a7.8 6.5 0 0115.6 0v.4a1.5 1.5 0 01-1.5 1.5H5.7a1.5 1.5 0 01-1.5-1.5z\" fill=\"#fff\"/>",
  "edit": "<path d=\"M15.2 3.6a2.3 2.3 0 013.2 0l2 2a2.3 2.3 0 010 3.2L9 20.2H3.8V15z\" fill=\"#fff\"/><path d=\"M13.4 5.6l5 5\" fill=\"none\" stroke=\"#000\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
  "pointer": "<path d=\"M5 3.5l14 7.2-6 1.8 3.6 6.8-2.8 1.5-3.6-6.8L5.8 18z\" fill=\"#fff\" stroke=\"#fff\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/>",
  "zoom": "<path d=\"M15.6 15.6l5 5\" fill=\"none\" stroke=\"#fff\" stroke-width=\"3.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><circle cx=\"10.2\" cy=\"10.2\" r=\"7.4\" fill=\"#fff\"/><path d=\"M10.2 7v6.4M7 10.2h6.4\" fill=\"none\" stroke=\"#000\" stroke-width=\"2.4\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
  "palette": "<path d=\"M12 3a9 9 0 100 18c1.5 0 2.3-.9 2.3-2 0-1.4-1.2-1.9-1.2-3.1 0-1.1.9-1.9 2.1-1.9H18a3 3 0 003-3C21 6.6 17 3 12 3z\" fill=\"#fff\"/><circle cx=\"7.6\" cy=\"11.4\" r=\"1.5\" fill=\"#000\"/><circle cx=\"10\" cy=\"7.4\" r=\"1.5\" fill=\"#000\"/><circle cx=\"14.6\" cy=\"7.4\" r=\"1.5\" fill=\"#000\"/><circle cx=\"17.2\" cy=\"10.8\" r=\"1.5\" fill=\"#000\"/>",
  "more": "<circle cx=\"12\" cy=\"5\" r=\"2.4\" fill=\"#fff\"/><circle cx=\"12\" cy=\"12\" r=\"2.4\" fill=\"#fff\"/><circle cx=\"12\" cy=\"19\" r=\"2.4\" fill=\"#fff\"/>",
  "chevron-up": "<path d=\"M6 15l6-6 6 6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"3.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
  "chevron-down": "<path d=\"M6 9l6 6 6-6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"3.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
  "spinner": "<circle cx=\"12\" cy=\"12\" r=\"8\" fill=\"none\" stroke=\"#fff\" stroke-width=\"3.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\".3\"/><path d=\"M12 4a8 8 0 018 8\" fill=\"none\" stroke=\"#fff\" stroke-width=\"3.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
  "camera": "<path d=\"M3 8.5A2.5 2.5 0 015.5 6h2l1.6-2.2h5.8L16.5 6h2A2.5 2.5 0 0121 8.5v9a2.5 2.5 0 01-2.5 2.5h-13A2.5 2.5 0 013 17.5z\" fill=\"#fff\"/><circle cx=\"12\" cy=\"12.8\" r=\"4.4\" fill=\"#000\"/><circle cx=\"12\" cy=\"12.8\" r=\"2.2\" fill=\"#fff\"/>",
  "images": "<rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"3.4\" fill=\"#fff\"/><circle cx=\"8.4\" cy=\"9.2\" r=\"1.9\" fill=\"#000\"/><path d=\"M5 18.4l4.6-5 3 3 2.6-2.8 4.4 4.8z\" fill=\"#000\"/>"
});
  const ALIASES = Object.freeze({
  "plus": "add",
  "xmark": "close",
  "cancel": "close",
  "check": "confirm",
  "draw-polygon": "draw",
  "layer-group": "layers",
  "comment-dots": "line",
  "location-crosshairs": "locate",
  "location-dot": "pin",
  "table-cells-large": "parcels",
  "map-location-dot": "map",
  "floppy-disk": "save",
  "rotate-left": "undo",
  "rotate-right": "redo",
  "trash-can": "trash",
  "chart-column": "chart",
  "circle-info": "info",
  "folder-open": "folder",
  "pen-to-square": "edit",
  "pen": "edit",
  "arrow-pointer": "pointer",
  "magnifying-glass-plus": "zoom",
  "ellipsis-vertical": "more"
});
  const ICON_CLASS = Object.freeze({
  "add": "add",
  "cancel": "close",
  "close": "close",
  "confirm": "confirm",
  "draw": "draw",
  "finish": "confirm",
  "layers": "layers",
  "line": "line",
  "locate": "locate",
  "parcels": "parcels",
  "save": "save",
  "user": "user",
  "undo": "undo"
});
  const TEXT_ICON = Object.freeze({
    "รับสรุปข้อมูลทาง LINE": "line",
    "ดูผลการตรวจสอบตำแหน่ง": "chart-column",
    "ดูรายละเอียด": "circle-info",
    "ดูแปลง": "map-location-dot",
    "บันทึกขอบเขต": "save",
    "บันทึกแปลง": "save",
    "บันทึกแก้ไข": "save",
    "เปิดแปลง": "folder-open",
    "ยกเลิก": "cancel",
    "ยกเลิกการวาด": "cancel",
    "ยกเลิกแก้ไข": "cancel",
    "ยืนยัน": "confirm",
    "ยืนยันตำแหน่ง": "confirm",
    "ลบ": "trash-can",
    "ลบแปลง": "trash-can",
    "ลองใหม่": "rotate-right",
    "วาดพื้นที่แปลง": "draw",
    "วิเคราะห์ใหม่": "rotate-right",
    "หาตำแหน่งปัจจุบัน": "locate",
    "แก้ไขข้อมูล": "pen-to-square",
    "แก้ไขขอบเขต": "draw",
    "แปลงของฉัน": "parcels",
    "แปลงชั่วคราว": "draw",
    "เปลี่ยนชื่อ": "pen",
    "เลือก": "arrow-pointer",
    "เพิ่มจุด": "add",
    "เสร็จสิ้น": "finish",
    "ย้อนจุด": "undo",
    "ซูม": "magnifying-glass-plus",
  });
  let maskCounter = 0;

  function create(name, options = {}) {
    const iconName = ICON_CLASS[name] || ALIASES[name] || (GLYPHS[name] ? name : null);
    if (!iconName) return null;
    const id = 'ui-icon-mask-' + (++maskCounter);
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('class', ['ui-icon', options.className].filter(Boolean).join(' '));
    icon.setAttribute('data-icon', iconName);
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    icon.setAttribute('focusable', 'false');
    const quote = String.fromCharCode(34);
    icon.innerHTML = '<mask id=' + quote + id + quote + ' maskUnits=' + quote + 'userSpaceOnUse' + quote + ' x=' + quote + '0' + quote + ' y=' + quote + '0' + quote + ' width=' + quote + '24' + quote + ' height=' + quote + '24' + quote + '>' +
      GLYPHS[iconName] + '</mask><rect width=' + quote + '24' + quote + ' height=' + quote + '24' + quote + ' fill=' + quote + 'currentColor' + quote + ' mask=' + quote + 'url(#' + id + ')' + quote + '/>';
    return icon;
  }

  function setLabel(element, iconName, text) {
    if (!element || typeof element.replaceChildren !== 'function') {
      if (element) element.textContent = text;
      return element;
    }
    const label = document.createElement('span');
    label.textContent = text;
    const icon = create(iconName);
    element.replaceChildren(...(icon ? [icon, label] : [label]));
    return element;
  }

  function setActionLabel(element, text, fallbackIcon) {
    const iconName = TEXT_ICON[text] || fallbackIcon;
    if (!iconName) { element.textContent = text; return element; }
    return setLabel(element, iconName, text);
  }

  function setChevron(element, isExpanded) {
    if (!element || typeof element.replaceChildren !== 'function') {
      if (element) element.textContent = isExpanded ? '⌃' : '⌄';
      return element;
    }
    const icon = create(isExpanded ? 'chevron-up' : 'chevron-down');
    element.replaceChildren(...(icon ? [icon] : []));
    return element;
  }

  window.MapUiIcons = Object.freeze({ create, setLabel, setActionLabel, setChevron });
})(window, document);
