(function (root) {
  "use strict";

  function parseAdminDate(value) {
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
    if (typeof value !== "string" || !value.trim()) return null;
    const source = value.trim();
    let date;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(source);
    if (match) date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    else date = new Date(source);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function formatAdminDate(value) {
    const date = parseAdminDate(value);
    if (!date) return "—";
    try {
      return new Intl.DateTimeFormat("th-TH-u-ca-buddhist", {
        day: "numeric", month: "short", year: "numeric",
      }).format(date);
    } catch {
      return "—";
    }
  }

  function daysLeft(expiry, now = new Date()) {
    const end = parseAdminDate(expiry);
    const start = parseAdminDate(now);
    if (!end || !start) return 0;
    return Math.max(0, Math.ceil((end.getTime() - start.getTime()) / 86400000));
  }

  const CONTACT_FIELDS = ["moo", "village", "subdistrict", "district", "phone"];
  const CONTACT_LOG_LABELS = {
    address_moo: "หมู่ที่", address_village: "หมู่บ้าน", address_subdistrict: "ตำบล",
    address_district: "อำเภอ", phone: "เบอร์โทร", last_error: "เหตุผลล่าสุด", attempts: "จำนวนครั้ง",
  };

  function normalizeOwnerContactValue(field, value) {
    if (value === null || value === undefined) return null;
    const text = String(value).trim();
    if (!text) return null;
    if (field === "moo") return /^\d+$/.test(text) ? Number(text) : text;
    if (field === "phone") return text.replace(/[\s-]+/g, "");
    return text;
  }

  function buildOwnerContactPatch(existing = {}, submitted = {}) {
    const patch = {};
    CONTACT_FIELDS.forEach((field) => {
      if (!Object.prototype.hasOwnProperty.call(submitted, field)) return;
      const next = normalizeOwnerContactValue(field, submitted[field]);
      const current = normalizeOwnerContactValue(field, existing?.[field]);
      if (next !== current) patch[field] = next;
    });
    return patch;
  }

  function safeNonNegativeInteger(value) {
    const parsed = typeof value === "string" && value.trim() ? Number(value) : value;
    return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
  }

  function formatAdminChanges(changes) {
    if (!changes || typeof changes !== "object" || Array.isArray(changes)) return "—";
    const rows = Object.entries(changes).map(([field, change]) => {
      if (!change || typeof change !== "object" || Array.isArray(change)) return null;
      const from = change.from == null || change.from === "" ? "—" : String(change.from);
      const to = change.to == null || change.to === "" ? "—" : String(change.to);
      return `${CONTACT_LOG_LABELS[field] || field}: ${from} → ${to}`;
    }).filter(Boolean);
    return rows.length ? rows.join("\n") : "—";
  }

  function photoCountLabel(value) {
    return Number.isFinite(value) ? `รูป ${value} รูป` : null;
  }

  const exported = { formatAdminDate, daysLeft, formatAdminChanges, photoCountLabel, buildOwnerContactPatch, safeNonNegativeInteger };
  if (typeof module !== "undefined" && module.exports) module.exports = exported;
  if (!root || !root.document) return;

  const document = root.document;
  const API = root.AdminApi;
  const $ = (selector, parent = document) => parent.querySelector(selector);
  const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
  const state = {
    liff: null, user: null, me: null, section: "parcels", parcelCursor: null,
    parcelFilters: {}, logCursor: null, logFilters: {}, parcels: [], selectedParcelId: null,
    parcelRequest: null, overview: null, users: null, detail: null, objectUrls: [], trashUrls: [],
    reauthStarted: false, loaded: new Set(), pendingSheetSync: new Map(),
  };

  const WATER_OPTIONS = [
    ["rain", "น้ำฝน"], ["irrigation", "ระบบชลประทาน"], ["surface", "แม่น้ำ / ลำห้วย / คลองธรรมชาติ"],
    ["pond", "สระ / บ่อกักเก็บน้ำ"], ["groundwater", "น้ำบาดาล"], ["other", "อื่น ๆ"],
  ];
  const FIELD_LABELS = {
    first_name: "ชื่อ", last_name: "นามสกุล",
    parcel_name: "ชื่อแปลง", crop_type: "ชนิดพืช", rice_variety: "พันธุ์", planting_date: "วันที่ปลูก",
    note: "หมายเหตุ", water_sources: "การใช้น้ำในแปลง", water_source_other: "แหล่งน้ำอื่น ๆ",
    landowner_first_name: "ชื่อเจ้าของแปลง", landowner_last_name: "นามสกุลเจ้าของแปลง",
    address_moo: "หมู่ที่", address_village: "หมู่บ้าน", address_subdistrict: "ตำบล",
    address_district: "อำเภอ", phone: "เบอร์โทร", last_error: "เหตุผลล่าสุด", attempts: "จำนวนครั้ง",
    remaining_files: "ไฟล์ที่เหลือ",
  };
  const ACTION_LABELS = {
    "parcel.create": "เพิ่มแปลง", "parcel.update": "แก้ไขแปลง", "parcel.delete": "ลบแปลง",
    "parcel.restore": "กู้คืนแปลง", "parcel.revert": "ย้อนการแก้ไข", "parcel.photos_add": "เพิ่มรูป",
    "parcel.photos_remove": "นำรูปออก", "photo.restore": "กู้คืนรูป", "admin.claim": "เข้าร่วมผู้ดูแล",
    "admin.invite_create": "สร้างคำเชิญ", "admin.invite_revoke": "ยกเลิกคำเชิญ", "admin.remove": "นำผู้ดูแลออก",
    "job.retry": "ลองใหม่", "job.close": "ปิดงานลบรูป", "user.update": "แก้ไขข้อมูลผู้ใช้",
  };

  function element(tag, text = "", className = "") {
    const node = document.createElement(tag);
    if (text !== undefined && text !== null) node.textContent = String(text);
    if (className) node.className = className;
    return node;
  }

  function actionButton(label, action, className = "panel-button secondary", iconName = "") {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    if (iconName && root.MapUiIcons?.setLabel) root.MapUiIcons.setLabel(button, iconName, label);
    else button.textContent = label;
    button.addEventListener("click", action);
    return button;
  }

  function setNotice(target, message, tone = "") {
    if (!target) return;
    target.textContent = message || "";
    target.classList.toggle("is-error", tone === "error");
    target.classList.toggle("is-success", tone === "success");
    target.hidden = !message;
  }

  function showAuth(message, tone = "", retry = false) {
    $("#admin-auth").hidden = false;
    $("#admin-shell").hidden = true;
    $("#admin-mobile-nav").hidden = true;
    setNotice($("#auth-notice"), message, tone);
    $("#auth-retry").hidden = !retry;
  }

  const { cropLabel } = root.AdminOverview;
  function nameOf(person) {
    const name = [person?.firstName || person?.ownerFirstName, person?.lastName || person?.ownerLastName].filter(Boolean).join(" ").trim();
    return name || person?.displayName || "ไม่ระบุชื่อ";
  }
  function displayValue(value) {
    if (value === null || value === undefined || value === "") return "—";
    if (Array.isArray(value)) return value.length ? value.map(String).join(", ") : "—";
    if (typeof value === "object") return "—";
    return String(value);
  }
  function waterLabel(code, other) {
    const names = (Array.isArray(code) ? code : []).map((value) => {
      if (value === "other") return other ? `อื่น ๆ: ${other}` : "อื่น ๆ";
      return WATER_OPTIONS.find(([key]) => key === value)?.[1] || value;
    });
    return names.length ? names.join(", ") : "ยังไม่ระบุ";
  }
  function thaiDateTime(value) {
    const date = parseAdminDate(value);
    if (!date) return "—";
    try {
      return new Intl.DateTimeFormat("th-TH-u-ca-buddhist", {
        dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok",
      }).format(date);
    } catch { return "—"; }
  }

  async function loadLiffSdk() {
    if (root.liff) return root.liff;
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://static.line-scdn.net/liff/edge/2/sdk.js";
      script.async = true;
      script.onload = () => root.liff ? resolve(root.liff) : reject(new Error("LIFF is unavailable"));
      script.onerror = () => reject(new Error("LIFF is unavailable"));
      document.head.appendChild(script);
    });
  }

  async function beginLogin() {
    const liffId = root.AdminLiffConfig?.liffId;
    if (typeof liffId !== "string" || !liffId.trim()) {
      showAuth("ยังไม่ได้ตั้งค่า LIFF สำหรับหน้าผู้ดูแล", "error");
      $("#auth-description").textContent = "กรุณาติดต่อผู้ดูแลระบบเพื่อเปิดใช้งานหน้านี้";
      $("#claim-form").hidden = true;
      return;
    }
    $("#auth-description").textContent = "กำลังตรวจสอบการเข้าสู่ระบบ";
    showAuth("กำลังเชื่อมต่อ LINE…");
    try {
      state.liff = await loadLiffSdk();
      await state.liff.init({ liffId });
      if (!state.liff.isLoggedIn()) {
        $("#auth-description").textContent = "กำลังเปิดหน้าเข้าสู่ระบบ LINE";
        state.liff.login({ redirectUri: root.location.href });
        return;
      }
      const token = state.liff.getIDToken();
      if (!token) {
        showAuth("เข้าสู่ระบบ LINE ไม่สำเร็จ กรุณาลองใหม่", "error");
        return;
      }
      API.setToken(token);
      API.setUnauthorizedHandler(handleUnauthorized);
      await loadSession();
    } catch {
      showAuth("เชื่อมต่อ LINE ไม่สำเร็จ กรุณาลองใหม่", "error");
    }
  }

  // LIFF keeps an expired ID token while its access token is still valid, so
  // clear it first in an external browser or login returns the same token.
  function loginAgain() {
    if (!state.liff?.login) throw new Error("LIFF is unavailable");
    if (!state.liff.isInClient?.() && state.liff.isLoggedIn?.()) state.liff.logout();
    state.liff.login({ redirectUri: `${root.location.origin}${root.location.pathname}` });
  }

  function handleUnauthorized() {
    let attemptedInSession = false;
    try { attemptedInSession = root.sessionStorage.getItem("admin-reauth-attempted") === "1"; } catch { /* Storage may be unavailable in an embedded browser. */ }
    if (state.reauthStarted || attemptedInSession) {
      showAuth("กรุณาเข้าสู่ระบบอีกครั้ง", "error", true);
      return;
    }
    state.reauthStarted = true;
    showAuth("เซสชันหมดอายุ กำลังเปิด LINE เพื่อเข้าสู่ระบบอีกครั้ง");
    try {
      try { root.sessionStorage.setItem("admin-reauth-attempted", "1"); } catch { /* Keep the in-memory one-attempt guard. */ }
      loginAgain();
    } catch {
      showAuth("กรุณาเข้าสู่ระบบอีกครั้ง", "error", true);
    }
  }

  async function loadSession() {
    try {
      const me = await API.getMe();
      try { root.sessionStorage.removeItem("admin-reauth-attempted"); } catch { /* Session storage is optional. */ }
      state.me = me;
      $("#auth-description").textContent = me.isAdmin ? "" : "หน้านี้สำหรับผู้ดูแลระบบ";
      if (!me.isAdmin) {
        showAuth("", "");
        $("#auth-description").textContent = "กรอกรหัสเชิญเพื่อเปิดใช้งานสิทธิ์ผู้ดูแล";
        $("#claim-form").hidden = false;
        return;
      }
      $("#admin-auth").hidden = true;
      $("#admin-shell").hidden = false;
      $("#admin-mobile-nav").hidden = false;
      $("#admin-identity").hidden = false;
      $("#admin-identity").textContent = nameOf(me);
      await loadSection(state.section, true);
    } catch (error) {
      // handleUnauthorized already shows the next step for a 401.
      if (error?.status === 401) return;
      showAuth(error.message || "โหลดข้อมูลผู้ดูแลไม่สำเร็จ", "error");
    }
  }

  function bindNavigation() {
    $$("[data-section]").forEach((button) => button.addEventListener("click", async () => {
      if (state.section === "users" && button.dataset.section !== "users") state.users.deactivate();
      state.section = button.dataset.section;
      $$("[data-section]").forEach((item) => {
        const active = item.dataset.section === state.section;
        item.classList.toggle("is-active", active);
        if (active) item.setAttribute("aria-current", "page");
        else item.removeAttribute("aria-current");
      });
      $$('[data-section-panel]').forEach((panel) => { panel.hidden = panel.dataset.sectionPanel !== state.section; });
      setNotice($("#admin-notice"), "");
      await loadSection(state.section);
    }));
  }

  async function loadSection(section, force = false) {
    if (!force && state.loaded.has(section) && !["parcels", "trash", "admins", "status", "users", "log"].includes(section)) return;
    if (section === "parcels") {
      state.overview.invalidateSize();
      await loadParcels(true);
    }
    else if (section === "users") await state.users.load();
    else if (section === "log") await loadLog(true);
    else if (section === "trash") await loadTrash();
    else if (section === "admins") await loadAdmins();
    else if (section === "status") await loadStatus();
    state.loaded.add(section);
  }

  async function refreshAfterParcelMutation() {
    if (state.section === "parcels") await loadParcels(true);
    if (state.section === "users") await state.users.load();
  }

  function detailRow({ title, meta, action, label, badge }) {
    const row = element("button", "", "admin-row admin-detail-row");
    row.type = "button";
    row.setAttribute("aria-label", `${label} ${title}`);
    const main = element("span", "", "admin-row-main");
    const metadata = element("span", meta, "admin-row-meta");
    metadata.id = `admin-row-meta-${++detailRowCounter}`;
    row.setAttribute("aria-describedby", metadata.id);
    main.append(element("span", title, "admin-row-title"));
    if (badge) main.append(element("span", badge, "admin-badge"));
    main.append(metadata);
    row.append(main);
    const chevron = root.MapUiIcons?.create("chevron-down");
    if (chevron) {
      chevron.classList.add("admin-row-chevron");
      row.append(chevron);
    }
    row.addEventListener("click", action);
    return row;
  }

  let detailRowCounter = 0;

  function landownerOf(parcel) {
    return [parcel.landownerFirstName, parcel.landownerLastName].filter(Boolean).join(" ");
  }

  function makeParcelRow(parcel) {
    const owner = landownerOf(parcel) || nameOf(parcel.owner || {
      ownerFirstName: parcel.ownerFirstName,
      ownerLastName: parcel.ownerLastName,
      displayName: parcel.ownerDisplayName,
    });
    const meta = [parcel.parcelCode, cropLabel(parcel.cropType), parcel.riceVariety, owner, `แก้ไขล่าสุด ${thaiDateTime(parcel.updatedAt || parcel.createdAt)}`].filter(Boolean).join(" · ");
    const row = detailRow({
      title: parcel.parcelName || parcel.parcelCode || "แปลง",
      meta, label: "เปิดรายละเอียดแปลง",
      action: () => {
        highlightParcelRow(parcel.id);
        state.overview.select(parcel.id, { fly: true });
        openParcel(parcel.id);
      },
    });
    row.dataset.parcelId = parcel.id;
    row.classList.toggle("is-selected", parcel.id === state.selectedParcelId);
    return row;
  }

  async function loadParcels(reset = false) {
    const loading = $("#parcels-loading");
    const list = $("#parcel-list");
    const empty = $("#parcels-empty");
    if (reset) {
      state.parcelCursor = null;
      state.parcelFilters = readParcelFilters();
      list.replaceChildren();
      state.parcels = [];
      state.overview.refresh(state.parcelFilters);
    }
    state.parcelRequest?.abort();
    const controller = new AbortController();
    state.parcelRequest = controller;
    loading.hidden = false;
    empty.hidden = true;
    $("#parcel-more").hidden = true;
    try {
      const response = await API.listParcels({ ...state.parcelFilters, cursor: state.parcelCursor }, { signal: controller.signal });
      if (controller.signal.aborted) return;
      const parcels = Array.isArray(response.parcels) ? response.parcels : [];
      state.parcels.push(...parcels);
      parcels.forEach((parcel) => list.append(makeParcelRow(parcel)));
      state.parcelCursor = response.nextCursor || null;
      $("#parcel-more").hidden = !state.parcelCursor;
      empty.hidden = state.parcels.length > 0;
    } catch (error) {
      if (!controller.signal.aborted) setNotice($("#admin-notice"), error.message || "โหลดรายการแปลงไม่สำเร็จ", "error");
    } finally {
      if (!controller.signal.aborted) loading.hidden = true;
    }
  }

  function readParcelFilters() {
    const form = $("#parcel-filter-form");
    return { q: form.elements.q.value.trim(), crop: form.elements.crop.value, tambon: form.elements.tambon.value };
  }

  async function highlightParcelRow(id, scroll = false) {
    state.selectedParcelId = id;
    let selected = $$("#parcel-list [data-parcel-id]").find((row) => row.dataset.parcelId === id);
    while (!selected && scroll && state.parcelCursor && state.selectedParcelId === id && state.section === "parcels") {
      const cursor = state.parcelCursor;
      await loadParcels();
      selected = $$("#parcel-list [data-parcel-id]").find((row) => row.dataset.parcelId === id);
      if (cursor === state.parcelCursor) break;
    }
    if (state.selectedParcelId !== id) return;
    $$("#parcel-list [data-parcel-id]").forEach((row) => {
      row.classList.toggle("is-selected", row === selected);
    });
    if (scroll && selected) selected.scrollIntoView({ block: "nearest" });
  }

  function renderTambonOptions(summary) {
    const field = $("#parcel-filter-form").elements.tambon;
    const selected = field.value;
    const selectedLabel = field.selectedOptions[0]?.textContent;
    const all = element("option", "ทุกตำบล");
    all.value = "";
    const options = (summary.tambons || []).map((item) => {
      const option = element("option", item.name);
      option.value = item.code;
      return option;
    });
    if (selected && !options.some((option) => option.value === selected)) {
      const option = element("option", selectedLabel || "ตำบลที่เลือก");
      option.value = selected;
      options.push(option);
    }
    field.replaceChildren(all, ...options);
    field.value = selected;
  }

  function fieldPair(container, label, value) {
    container.append(element("dt", label), element("dd", displayValue(value)));
  }

  function detailGroup(title, pairs) {
    const section = element("section", "", "admin-detail-group");
    section.append(element("h3", title));
    const grid = element("dl", "", "admin-detail-grid");
    pairs.forEach(([label, value]) => fieldPair(grid, label, value));
    section.append(grid);
    return section;
  }

  function parcelCoordinate(parcel) {
    const point = parcel.representativePoint;
    if (point && Number.isFinite(Number(point.latitude)) && Number.isFinite(Number(point.longitude))) {
      return `${Number(point.latitude).toFixed(6)}, ${Number(point.longitude).toFixed(6)}`;
    }
    return "—";
  }

  function clearObjectUrls(target = state.objectUrls) {
    target.splice(0).forEach((url) => { try { root.URL.revokeObjectURL(url); } catch { /* Ignore browser cleanup errors. */ } });
  }

  function openPhotoViewer(url, alt) {
    const image = $("#photo-viewer-image");
    image.src = url;
    image.alt = alt;
    image.hidden = false;
    $("#photo-viewer").showModal();
  }

  async function loadPhoto(parent, fetchPhoto, alt, urls) {
    const placeholder = element("div", "", "admin-photo admin-photo-placeholder");
    placeholder.setAttribute("role", "status");
    placeholder.setAttribute("aria-label", "กำลังโหลดรูป");
    const spinner = element("span", "", "admin-photo-spinner");
    spinner.setAttribute("aria-hidden", "true");
    placeholder.append(spinner, element("span", "กำลังโหลดรูป"));
    parent.append(placeholder);
    try {
      const blob = await fetchPhoto();
      if (!placeholder.isConnected) return;
      const url = root.URL.createObjectURL(blob);
      urls.push(url);
      const photo = element("img", "", "admin-photo");
      photo.alt = alt;
      photo.src = url;
      const open = element("button", "", "admin-photo-button");
      open.type = "button";
      open.setAttribute("aria-label", `ดูภาพเต็ม ${alt}`);
      open.append(photo);
      open.addEventListener("click", () => openPhotoViewer(url, alt));
      placeholder.replaceWith(open);
    } catch {
      placeholder.setAttribute("aria-label", "โหลดรูปไม่สำเร็จ");
      placeholder.replaceChildren(element("span", "โหลดรูปไม่สำเร็จ"));
    }
  }

  async function loadParcelPhotos(parcel, parent) {
    const images = Array.isArray(parcel.images) ? parcel.images : [];
    const group = element("section", "", "admin-detail-group");
    group.append(element("h3", `รูปภาพ (${images.length})`));
    const photos = element("div", "", "admin-photo-list");
    group.append(photos);
    parent.append(group);
    for (const image of images) {
      const index = Number(image?.index);
      if (!Number.isInteger(index) || index < 0 || index > 4) continue;
      if (!photos.isConnected || !$("#parcel-dialog").open) break;
      await loadPhoto(photos, () => API.getParcelImage(parcel.id, index), `รูปแปลง ${index + 1}`, state.objectUrls);
    }
  }

  async function fillMapPopup({ body, actions }, { id }, signal, update) {
    const urls = [];
    signal.addEventListener("abort", () => clearObjectUrls(urls), { once: true });
    body.append(element("p", "กำลังโหลดข้อมูล…", "admin-map-popup-status"));
    let parcel;
    try {
      const response = await API.getParcel(id, signal);
      parcel = response.parcel || response;
    } catch {
      if (!signal.aborted) body.replaceChildren(element("p", "โหลดข้อมูลไม่สำเร็จ", "admin-map-popup-status"));
      return;
    }
    if (signal.aborted) return;
    // Parcels saved before the owner fields existed have no parcel owner; show whose account it is instead.
    const landowner = landownerOf(parcel);
    const facts = element("dl", "", "admin-map-popup-facts");
    [
      landowner ? ["เจ้าของแปลง", landowner] : ["เจ้าของบัญชี", nameOf(parcel.owner)],
      ["พืช", [cropLabel(parcel.cropType), parcel.riceVariety].filter(Boolean).join(" · ")],
      ["พื้นที่", parcel.areaRai == null ? "—" : `${parcel.areaRai} ไร่`],
      ["วันปลูก", formatAdminDate(parcel.plantingDate)],
      ["แหล่งน้ำ", waterLabel(parcel.waterSources, parcel.waterSourceOther)],
    ].forEach(([label, value]) => facts.append(element("dt", label), element("dd", value)));
    body.replaceChildren(facts);
    const coordinate = parcelCoordinate(parcel);
    if (coordinate !== "—") {
      const link = element("a", "นำทาง", "panel-button secondary admin-map-popup-navigate");
      link.href = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(coordinate.replace(" ", ""))}`;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      actions.append(link);
    }
    const first = (Array.isArray(parcel.images) ? parcel.images : [])[0];
    if (!first) return;
    const photo = element("div", "", "admin-map-popup-photo");
    body.prepend(photo);
    update();
    await loadPhoto(photo, () => API.getParcelImage(id, first.index), "รูปแปลง 1", urls);
    if (signal.aborted) clearObjectUrls(urls);
  }

  async function openParcel(id) {
    const dialog = $("#parcel-dialog");
    const body = $("#parcel-dialog-body");
    clearObjectUrls();
    body.replaceChildren(element("p", "กำลังโหลดข้อมูลแปลง…", "admin-loading"));
    $("#parcel-dialog-title").textContent = "รายละเอียดแปลง";
    if (!dialog.open) dialog.showModal();
    try {
      const response = await API.getParcel(id);
      const parcel = response.parcel || response;
      state.detail = parcel;
      renderParcelDetails(parcel, body);
      await loadParcelPhotos(parcel, body);
    } catch (error) {
      body.replaceChildren(element("p", error.message || "โหลดรายละเอียดแปลงไม่สำเร็จ", "admin-notice is-error"));
    }
  }

  function renderParcelDetails(parcel, body) {
    body.replaceChildren();
    const content = element("div", "", "admin-parcel-details");
    const owner = parcel.owner || {};
    const ownerName = [owner.firstName, owner.lastName].filter(Boolean).join(" ") || owner.displayName || "ไม่ระบุชื่อ";
    const landownerName = landownerOf(parcel) || "—";
    content.append(detailGroup("ข้อมูลแปลง", [
      ["รหัสแปลง", parcel.parcelCode], ["ชื่อแปลง", parcel.parcelName], ["พื้นที่", parcel.areaRai == null ? "—" : `${parcel.areaRai} ไร่`],
      ["พื้นที่ตารางเมตร", parcel.areaSqm == null ? "—" : `${parcel.areaSqm} ตร.ม.`],
      ["พิกัด", parcelCoordinate(parcel)], ["ชนิดพืช", cropLabel(parcel.cropType)], ["พันธุ์", parcel.riceVariety],
      ["วันที่ปลูก", formatAdminDate(parcel.plantingDate)], ["หมายเหตุ", parcel.note],
      ["สร้างเมื่อ", thaiDateTime(parcel.createdAt)], ["แก้ไขล่าสุด", thaiDateTime(parcel.updatedAt)],
    ]));
    content.append(detailGroup("ข้อมูลเจ้าของและผู้บันทึก", [
      ["เจ้าของบัญชี", ownerName], ["ชื่อ LINE ที่แสดง", owner.displayName || "—"],
      ["เจ้าของแปลง", landownerName], ["ผู้บันทึกข้อมูล", parcel.recorderRole === "officer" ? "เจ้าหน้าที่" : parcel.recorderRole === "owner" ? "เจ้าของแปลง" : "—"],
    ]));
    const contact = owner.contact || {};
    const ownerContactGroup = detailGroup("ข้อมูลเจ้าของ", [
      ["หมู่ที่", contact.moo], ["หมู่บ้าน", contact.village], ["ตำบล", contact.subdistrict],
      ["อำเภอ", contact.district], ["เบอร์โทร", contact.phone],
    ]);
    const contactActions = element("div", "", "admin-dialog-actions");
    contactActions.append(actionButton("แก้ไขข้อมูลเจ้าของ", () => renderOwnerContactForm(parcel), "panel-button secondary", "edit"));
    ownerContactGroup.append(contactActions);
    content.append(ownerContactGroup);
    content.append(detailGroup("การใช้น้ำในแปลง", [["แหล่งน้ำ", waterLabel(parcel.waterSources, parcel.waterSourceOther)]]));
    body.append(content);
    const actions = element("div", "", "admin-dialog-actions");
    actions.append(actionButton("แก้ไขข้อมูล", () => renderEditForm(parcel), "panel-button secondary", "edit"));
    actions.append(actionButton("ลบแปลง", () => confirmDelete(parcel), "panel-button danger", "trash"));
    body.append(actions);
  }

  function createField(label, name, type, value, options = {}) {
    const wrapper = element("label", "", "admin-field");
    wrapper.append(element("span", label));
    let input;
    if (type === "select") {
      input = document.createElement("select");
      options.choices.forEach(([optionValue, optionLabel]) => {
        const option = element("option", optionLabel);
        option.value = optionValue;
        input.append(option);
      });
    } else if (type === "textarea") input = document.createElement("textarea");
    else input = document.createElement("input");
    input.name = name;
    if (type !== "select" && type !== "textarea") input.type = type;
    if (options.maxLength) input.maxLength = options.maxLength;
    if (options.required) input.required = true;
    if (options.inputMode) input.inputMode = options.inputMode;
    if (options.autocomplete) input.autocomplete = options.autocomplete;
    if (options.min !== undefined) input.min = String(options.min);
    if (options.max !== undefined) input.max = String(options.max);
    if (options.step !== undefined) input.step = String(options.step);
    input.value = value == null ? "" : String(value);
    wrapper.append(input);
    return wrapper;
  }

  function renderEditForm(parcel) {
    const body = $("#parcel-dialog-body");
    const form = element("form", "", "admin-edit-form");
    form.append(createField("ชื่อแปลง", "parcelName", "text", parcel.parcelName, { maxLength: 150 }));
    form.append(createField("ชนิดพืช", "cropType", "select", parcel.cropType, {
      choices: [["rice", "ข้าว"], ["maize", "ข้าวโพด"]], required: true,
    }));
    form.append(createField("พันธุ์", "riceVariety", "text", parcel.riceVariety, { maxLength: 150, required: true }));
    form.append(createField("วันที่ปลูก", "plantingDate", "date", parcel.plantingDate));
    form.append(createField("หมายเหตุ", "note", "textarea", parcel.note, { maxLength: 2000 }));
    const waterWrap = element("fieldset", "", "admin-detail-group admin-edit-form");
    waterWrap.append(element("legend", "การใช้น้ำในแปลง"));
    const checks = element("div", "", "admin-check-list");
    WATER_OPTIONS.forEach(([key, label]) => {
      const check = element("label", "", "admin-check");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.name = "waterSources";
      input.value = key;
      input.checked = Array.isArray(parcel.waterSources) && parcel.waterSources.includes(key);
      check.append(input, element("span", label));
      checks.append(check);
    });
    waterWrap.append(checks, createField("ระบุแหล่งน้ำอื่น ๆ", "waterSourceOther", "text", parcel.waterSourceOther, { maxLength: 200 }));
    form.append(waterWrap);
    form.append(createField("ชื่อเจ้าของแปลง", "landownerFirstName", "text", parcel.landownerFirstName, { maxLength: 80 }));
    form.append(createField("นามสกุลเจ้าของแปลง", "landownerLastName", "text", parcel.landownerLastName, { maxLength: 80 }));
    const ownerReadOnly = element("p", `ผู้บันทึกข้อมูล: ${parcel.recorderRole === "officer" ? "เจ้าหน้าที่" : parcel.recorderRole === "owner" ? "เจ้าของแปลง" : "—"}`, "admin-help");
    form.append(ownerReadOnly);
    const actions = element("div", "", "admin-dialog-actions");
    const save = element("button", "บันทึกแก้ไข", "panel-button");
    save.type = "submit";
    const cancel = actionButton("ยกเลิก", () => renderParcelDetails(parcel, body), "panel-button secondary");
    actions.append(save, cancel);
    form.append(actions);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      save.disabled = true;
      const data = new FormData(form);
      const waterSources = $$('input[name="waterSources"]:checked', form).map((input) => input.value);
      const payload = {
        parcelName: String(data.get("parcelName") || "").trim(),
        cropType: String(data.get("cropType") || "").trim(),
        riceVariety: String(data.get("riceVariety") || "").trim(),
        plantingDate: String(data.get("plantingDate") || "") || null,
        note: String(data.get("note") || "").trim(),
        waterSources,
        waterSourceOther: waterSources.includes("other") ? String(data.get("waterSourceOther") || "").trim() : null,
        landownerFirstName: String(data.get("landownerFirstName") || "").trim() || null,
        landownerLastName: String(data.get("landownerLastName") || "").trim() || null,
      };
      try {
        const response = await API.updateParcel(parcel.id, payload);
        const changed = response.parcel || parcel;
      const mirrorPending = Boolean(response.mirrorPending || response.sheetPending);
      setNotice($("#admin-notice"), mirrorPending ? "บันทึกแล้ว แต่การซิงก์ข้อมูลยังไม่สำเร็จ" : "บันทึกการแก้ไขแล้ว", mirrorPending ? "error" : "success");
        await refreshAfterParcelMutation();
        const refreshed = await API.getParcel(parcel.id);
        renderParcelDetails(refreshed.parcel || changed, body);
      } catch (error) {
        setNotice($("#admin-notice"), error.message || "บันทึกการแก้ไขไม่สำเร็จ", "error");
        save.disabled = false;
      }
    });
    body.replaceChildren(form);
  }

  function renderOwnerContactForm(parcel) {
    const body = $("#parcel-dialog-body");
    const existing = parcel.owner?.contact || {};
    const form = element("form", "", "admin-edit-form admin-contact-form");
    form.id = "owner-contact-form";
    form.dataset.ownerContactForm = "";
    form.append(createField("หมู่ที่", "moo", "text", existing.moo, { inputMode: "numeric", maxLength: 3 }));
    form.append(createField("หมู่บ้าน", "village", "text", existing.village, { maxLength: 120 }));
    form.append(createField("ตำบล", "subdistrict", "text", existing.subdistrict, { maxLength: 120 }));
    form.append(createField("อำเภอ", "district", "text", existing.district, { maxLength: 120 }));
    form.append(createField("เบอร์โทร", "phone", "tel", existing.phone, { inputMode: "numeric", maxLength: 20, autocomplete: "tel" }));
    const feedback = element("div", "", "admin-notice");
    feedback.setAttribute("role", "alert");
    feedback.hidden = true;
    form.append(feedback);
    const actions = element("div", "", "admin-dialog-actions");
    const save = element("button", "บันทึกข้อมูลเจ้าของ", "panel-button");
    save.type = "submit";
    const cancel = actionButton("ยกเลิก", () => renderParcelDetails(parcel, body), "panel-button secondary", "close");
    actions.append(save, cancel);
    form.append(actions);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      save.disabled = true;
      feedback.hidden = true;
      feedback.classList.remove("is-error", "is-success");
      feedback.textContent = "";
      const data = new FormData(form);
      const submitted = Object.fromEntries(CONTACT_FIELDS.map((field) => [field, data.get(field)]));
      const changed = buildOwnerContactPatch(existing, submitted);
      if (Object.keys(changed).length === 0) {
        feedback.textContent = "ไม่มีข้อมูลเปลี่ยนแปลง";
        feedback.classList.add("is-success");
        feedback.hidden = false;
        save.disabled = false;
        return;
      }
      try {
        const response = await API.updateOwnerContact(parcel.id, changed);
        const nextContact = response.contact || { ...existing, ...changed };
        const updated = { ...parcel, owner: { ...(parcel.owner || {}), contact: nextContact } };
        state.loaded.delete("parcels");
        state.loaded.delete("log");
        setNotice($("#admin-notice"), "บันทึกข้อมูลเจ้าของแล้ว", "success");
        renderParcelDetails(updated, body);
      } catch (error) {
        feedback.textContent = error.message || "บันทึกข้อมูลเจ้าของไม่สำเร็จ";
        feedback.classList.add("is-error");
        feedback.hidden = false;
        save.disabled = false;
      }
    });
    body.replaceChildren(form);
  }

  async function confirmDelete(parcel) {
    if (!root.Swal?.fire) {
      setNotice($("#admin-notice"), "ไม่สามารถเปิดหน้าต่างยืนยันการลบได้", "error");
      return;
    }
    const parcelDialog = $("#parcel-dialog");
    const reopenParcelDialog = parcelDialog.open;
    if (reopenParcelDialog) parcelDialog.close();
    const result = await root.Swal.fire({
      title: "ลบแปลงนี้หรือไม่",
      text: `พิมพ์รหัส ${parcel.parcelCode} เพื่อยืนยัน`,
      input: "text",
      inputAttributes: { autocomplete: "off", autocapitalize: "off", spellcheck: "false", "aria-label": "รหัสแปลงเพื่อยืนยันการลบ" },
      didOpen: (popup) => {
        const input = root.Swal.getInput();
        const confirm = root.Swal.getConfirmButton();
        confirm.disabled = true;
        input.addEventListener("input", () => { confirm.disabled = input.value.trim() !== parcel.parcelCode; });
        input.focus();
      },
      preConfirm: (value) => {
        const normalized = typeof value === "string" ? value.trim() : "";
        if (normalized !== parcel.parcelCode) {
          root.Swal.showValidationMessage("กรุณาพิมพ์รหัสแปลงให้ตรงกัน");
          return false;
        }
        return normalized;
      },
      showCancelButton: true,
      confirmButtonText: "ลบแปลง",
      cancelButtonText: "ยกเลิก",
      buttonsStyling: false,
      customClass: { popup: "admin-alert-popup", confirmButton: "panel-button danger", cancelButton: "panel-button secondary" },
    });
    if (!result.isConfirmed) {
      if (reopenParcelDialog) await openParcel(parcel.id);
      return;
    }
    try {
      await API.deleteParcel(parcel.id, result.value);
      parcelDialog.close();
      setNotice($("#admin-notice"), "ลบแปลงแล้ว และเริ่มเก็บไว้ในถังขยะ 30 วัน", "success");
      await refreshAfterParcelMutation();
    } catch (error) {
      if (reopenParcelDialog) await openParcel(parcel.id);
      setNotice($("#admin-notice"), error.message || "ลบแปลงไม่สำเร็จ", "error");
    }
  }

  function actionName(action) { return ACTION_LABELS[action] || action || "รายการ"; }
  function actorName(entry) {
    if (entry.actorKind === "system") return "ระบบ";
    return nameOf(entry.actor || {
      firstName: entry.actorFirstName,
      lastName: entry.actorLastName,
      displayName: entry.actorDisplayName,
    });
  }

  function logValue(field, value) {
    if (value === null || value === undefined || value === "") return "—";
    if (field === "crop_type") return cropLabel(value);
    if (field === "planting_date") return formatAdminDate(value);
    if (field === "water_sources") return waterLabel(value, "");
    return displayValue(value);
  }

  function makeLogRow(entry) {
    const row = element("article", "", "admin-row");
    const main = element("div", "", "admin-row-main");
    const title = [actionName(entry.action), entry.parcel?.parcelCode || entry.parcelCode, entry.parcel?.parcelName].filter(Boolean).join(" · ");
    main.append(element("p", title, "admin-row-title"));
    main.append(element("p", `${actorName(entry)} · ${thaiDateTime(entry.at)}`, "admin-row-meta"));
    if (entry.target) main.append(element("p", `ผู้ถูกจัดการ: ${nameOf(entry.target)}`, "admin-row-meta"));
    if (entry.changes) {
      const changes = Object.entries(entry.changes).map(([field, change]) => {
        const label = FIELD_LABELS[field] || field;
        const from = logValue(field, change?.from);
        const to = logValue(field, change?.to);
        return `${label}: ${from} → ${to}`;
      }).join("\n");
      main.append(element("p", changes, "admin-row-detail"));
    }
    const photoLabel = photoCountLabel(entry.photoCount);
    if (photoLabel) main.append(element("p", photoLabel, "admin-row-meta"));
    if (entry.action === "parcel.update" && entry.id) {
      const action = element("div", "", "admin-row-actions");
      action.append(actionButton("ย้อนการแก้นี้", () => confirmRevert(entry), "panel-button secondary", "undo"));
      row.append(main, action);
    } else if (entry.action === "parcel.restore" && entry.restoreDeleteLogId) {
      const action = element("div", "", "admin-row-actions");
      action.append(actionButton("ซิงก์ Sheet ซ้ำ", () => resyncParcel(entry.restoreDeleteLogId),
        "panel-button secondary", "redo"));
      row.append(main, action);
    } else row.append(main);
    return row;
  }

  async function loadLog(reset = false) {
    const loading = $("#log-loading");
    const list = $("#log-list");
    if (reset) {
      state.logCursor = null;
      state.logFilters = readLogFilters();
      list.replaceChildren();
    }
    loading.hidden = false;
    $("#log-empty").hidden = true;
    $("#log-more").hidden = true;
    try {
      const response = await API.listLog({ ...state.logFilters, cursor: state.logCursor });
      const entries = Array.isArray(response.entries) ? response.entries : [];
      entries.forEach((entry) => list.append(makeLogRow(entry)));
      state.logCursor = response.nextCursor || null;
      $("#log-more").hidden = !state.logCursor;
      $("#log-empty").hidden = list.childElementCount > 0;
    } catch (error) { setNotice($("#admin-notice"), error.message || "โหลดประวัติไม่สำเร็จ", "error"); }
    finally { loading.hidden = true; }
  }

  function readLogFilters() {
    const form = $("#log-filter-form");
    return { action: form.elements.action.value, actorKind: form.elements.actorKind.value, parcel: form.elements.parcel.value.trim() };
  }

  async function confirmRevert(entry) {
    const accepted = root.Swal?.fire ? await root.Swal.fire({
      title: "ย้อนการแก้ไขนี้หรือไม่",
      text: "ระบบจะย้อนเฉพาะข้อมูลที่ยังไม่มีการแก้ไขต่อจากรายการนี้",
      icon: "warning", showCancelButton: true, confirmButtonText: "ย้อนการแก้ไข", cancelButtonText: "ยกเลิก",
      buttonsStyling: false,
      customClass: { popup: "admin-alert-popup", confirmButton: "panel-button", cancelButton: "panel-button secondary" },
    }) : { isConfirmed: false };
    if (!accepted.isConfirmed) return;
    try {
      const response = await API.revertLog(entry.id);
      const mirrorPending = Boolean(response.mirrorPending || response.sheetPending);
      setNotice($("#admin-notice"), mirrorPending ? "ย้อนข้อมูลแล้ว แต่การซิงก์ยังไม่สำเร็จ" : "ย้อนการแก้ไขแล้ว", mirrorPending ? "error" : "success");
      await loadLog(true);
    } catch (error) { setNotice($("#admin-notice"), error.message || "ย้อนการแก้ไขไม่สำเร็จ", "error"); }
  }

  function daysForEntry(entry, dateFields) {
    for (const field of dateFields) {
      if (entry?.[field]) return daysLeft(entry[field]);
    }
    return 0;
  }

  function makeTrashParcelRow(parcel) {
    const row = element("article", "", "admin-row");
    const main = element("div", "", "admin-row-main");
    const details = parcel.parcel || parcel;
    const code = details.parcelCode || details.code || "แปลงที่ลบ";
    main.append(element("p", [code, details.parcelName].filter(Boolean).join(" · "), "admin-row-title"));
    const isDataOnly = parcel.restoreKind === "data_only";
    const isPurging = parcel.restoreKind === "purging" || parcel.jobStatus === "processing";
    const remaining = Number.isFinite(Number(parcel.daysLeft)) ? Math.max(0, Number(parcel.daysLeft)) : daysForEntry(parcel, ["holdUntil", "expiresAt"]);
    main.append(element("p", `ลบเมื่อ ${thaiDateTime(parcel.deletedAt)} · เหลือ ${remaining} วัน`, "admin-row-meta"));
    const badge = parcel.sheetPending ? "รอซิงก์ข้อมูลไป Sheet" : isPurging ? "กำลังลบรูปถาวร กู้คืนไม่ได้" : isDataOnly ? "กู้ได้เฉพาะข้อมูล รูปถูกลบแล้ว" : "กู้ได้พร้อมรูป";
    main.append(element("span", badge, `admin-badge${parcel.sheetPending || isDataOnly || isPurging ? " is-warning" : ""}`));
    const actions = element("div", "", "admin-row-actions");
    const key = parcel.id ?? parcel.jobId ?? parcel.logId;
    if (key !== undefined && key !== null && !parcel.sheetPending && parcel.canRestore !== false && !isPurging) {
      actions.append(actionButton("กู้คืน", () => confirmRestoreParcel(parcel, isDataOnly), "panel-button secondary", "undo"));
    }
    if (key !== undefined && key !== null && parcel.sheetPending) actions.append(actionButton("กู้ Sheet ซ้ำ", () => resyncParcel(key), "panel-button secondary", "redo"));
    row.append(main, actions);
    return row;
  }

  async function confirmRestoreParcel(parcel, isDataOnly) {
    const warning = isDataOnly ? "กู้ได้เฉพาะข้อมูล รูปถูกลบแล้ว" : "ระบบจะกู้ข้อมูลแปลงและรูปที่ยังอยู่ในช่วงเก็บรักษา";
    const result = root.Swal?.fire ? await root.Swal.fire({
      title: "กู้คืนแปลงนี้หรือไม่", text: warning, icon: isDataOnly ? "warning" : "question",
      showCancelButton: true, confirmButtonText: "กู้คืนแปลง", cancelButtonText: "ยกเลิก",
      buttonsStyling: false,
      customClass: { popup: "admin-alert-popup", confirmButton: "panel-button", cancelButton: "panel-button secondary" },
    }) : { isConfirmed: false };
    if (!result.isConfirmed) return;
    const key = parcel.id ?? parcel.jobId ?? parcel.logId;
    if (key === undefined || key === null) return;
    try {
      const response = await API.restoreParcel(key);
      const pending = Boolean(response.sheetPending || response.mirrorPending);
      if (pending) state.pendingSheetSync.set(String(key), { ...parcel, restoreKind: "sheet_pending", canRestore: false, sheetPending: true });
      setNotice($("#admin-notice"), pending ? "กู้คืนข้อมูลแล้ว แต่การซิงก์ Sheet ยังไม่สำเร็จ" : "กู้คืนแปลงแล้ว", pending ? "error" : "success");
      state.loaded.delete("parcels");
      await loadTrash();
    } catch (error) { setNotice($("#admin-notice"), error.message || "กู้คืนแปลงไม่สำเร็จ", "error"); }
  }

  async function resyncParcel(key) {
    try {
      const response = await API.resyncParcelSheet(key);
      if (response.sheetPending) {
        setNotice($("#admin-notice"), "ยังซิงก์ Sheet ไม่สำเร็จ กรุณาลองอีกครั้ง", "error");
        return;
      }
      state.pendingSheetSync.delete(String(key));
      setNotice($("#admin-notice"), "ซิงก์ข้อมูลแปลงไปยัง Sheet แล้ว", "success");
      await loadTrash();
    } catch (error) { setNotice($("#admin-notice"), error.message || "ซิงก์ Sheet ไม่สำเร็จ", "error"); }
  }

  async function appendTrashPhotoRow(photo, parent) {
    const row = element("article", "", "admin-row");
    const main = element("div", "", "admin-row-main");
    const code = photo.parcelCode || "แปลง";
    main.append(element("p", `รูปที่นำออกจากแปลง · ${code}`, "admin-row-title"));
    const remaining = Number.isFinite(Number(photo.daysLeft)) ? Math.max(0, Number(photo.daysLeft)) : daysForEntry(photo, ["holdUntil", "expiresAt"]);
    main.append(element("p", `นำรูปออกเมื่อ ${thaiDateTime(photo.deletedAt)} · เหลือ ${remaining} วัน`, "admin-row-meta"));
    if (photo.canRestore === false) main.append(element("span", "รูปหมดช่วงกู้คืนหรือกำลังลบถาวร", "admin-badge is-warning"));
    const key = photo.key || photo.photoKey;
    const actions = element("div", "", "admin-row-actions");
    if (key && photo.canRestore !== false) actions.append(actionButton("กู้คืนรูป", () => confirmRestorePhoto(photo), "panel-button secondary", "undo"));
    row.append(main, actions);
    parent.append(row);
    if (key) await loadPhoto(main, () => API.getTrashPhoto(key), `ภาพที่นำออกจากแปลง ${code}`, state.trashUrls);
  }

  async function confirmRestorePhoto(photo) {
    const result = root.Swal?.fire ? await root.Swal.fire({
      title: "กู้คืนรูปนี้หรือไม่",
      text: "ระบบจะนำรูปกลับเข้าแปลง หากแปลงมีรูปครบ 5 รูปจะกู้คืนไม่ได้",
      showCancelButton: true, confirmButtonText: "กู้คืนรูป", cancelButtonText: "ยกเลิก",
      buttonsStyling: false,
      customClass: { popup: "admin-alert-popup", confirmButton: "panel-button", cancelButton: "panel-button secondary" },
    }) : { isConfirmed: false };
    if (!result.isConfirmed) return;
    const key = photo.key || photo.photoKey;
    if (!key) return;
    try {
      await API.restorePhoto(key);
      setNotice($("#admin-notice"), "กู้คืนรูปแล้ว", "success");
      await loadTrash();
    } catch (error) { setNotice($("#admin-notice"), error.message || "กู้คืนรูปไม่สำเร็จ", "error"); }
  }

  async function loadTrash() {
    const loading = $("#trash-loading");
    const parcelsList = $("#trash-parcels-list");
    const photosList = $("#trash-photos-list");
    $("#trash-empty")?.remove();
    const parcelEmpty = ensureTrashEmptyLine(parcelsList, "trash-parcels-empty", "ไม่มีแปลงที่ลบ");
    const photoEmpty = ensureTrashEmptyLine(photosList, "trash-photos-empty", "ไม่มีรูปที่นำออก");
    parcelEmpty.hidden = true;
    photoEmpty.hidden = true;
    clearObjectUrls(state.trashUrls);
    parcelsList.replaceChildren();
    photosList.replaceChildren();
    loading.hidden = false;
    try {
      const response = await API.listTrash();
      const parcels = Array.isArray(response.parcels) ? response.parcels : [];
      state.pendingSheetSync.forEach((pendingParcel, id) => {
        const existing = parcels.findIndex((parcel) => String(parcel.id) === id);
        if (existing >= 0) parcels[existing] = { ...parcels[existing], sheetPending: true };
        else parcels.push(pendingParcel);
      });
      const photos = Array.isArray(response.photos) ? response.photos : [];
      parcels.forEach((parcel) => parcelsList.append(makeTrashParcelRow(parcel)));
      for (const photo of photos) await appendTrashPhotoRow(photo, photosList);
      parcelEmpty.hidden = parcelsList.childElementCount > 0;
      photoEmpty.hidden = photosList.childElementCount > 0;
    } catch (error) { setNotice($("#admin-notice"), error.message || "โหลดถังขยะไม่สำเร็จ", "error"); }
    finally { loading.hidden = true; }
  }

  function ensureTrashEmptyLine(list, id, text) {
    let empty = $(`#${id}`);
    if (!empty) {
      empty = element("div", text, "admin-empty");
      empty.id = id;
      list.before(empty);
    }
    return empty;
  }

  function makeAdminRow(admin) {
    const row = element("article", "", "admin-row");
    const main = element("div", "", "admin-row-main");
    const heading = element("div", "", "admin-row-heading");
    heading.append(element("p", nameOf(admin), "admin-row-title"));
    main.append(heading);
    if (admin.displayName) main.append(element("p", admin.displayName, "admin-row-meta"));
    const actions = element("div", "", "admin-row-actions");
    if (admin.isOwner) heading.append(element("span", "เจ้าของระบบ", "admin-badge"));
    const isSelf = Boolean(admin.isSelf || admin.isCurrentUser);
    const userId = admin.userId || admin.id;
    if (!admin.isOwner && !isSelf && userId) {
      actions.append(actionButton("นำผู้ดูแลออก", () => confirmRemoveAdmin({ ...admin, userId }), "panel-button danger", "trash"));
    } else if (isSelf) heading.append(element("span", "บัญชีของคุณ", "admin-badge"));
    row.append(main, actions);
    return row;
  }

  function makeInviteRow(invite) {
    const row = element("article", "", "admin-row");
    const main = element("div", "", "admin-row-main");
    main.append(element("p", "คำเชิญผู้ดูแล", "admin-row-title"));
    const remaining = Number.isFinite(Number(invite.daysLeft))
      ? Math.max(0, Number(invite.daysLeft))
      : daysForEntry(invite, ["expiresAt"]);
    const expiry = invite.expiresAt === null ? "ไม่หมดอายุ" : `หมดอายุ ${thaiDateTime(invite.expiresAt)} · เหลือ ${remaining} วัน`;
    main.append(element("p", expiry, "admin-row-meta"));
    const actions = element("div", "", "admin-row-actions");
    const hash = invite.codeHash || invite.hash || invite.id;
    if (hash) actions.append(actionButton("ยกเลิกคำเชิญ", () => revokeInvite(hash), "panel-button secondary", "close"));
    row.append(main, actions);
    return row;
  }

  async function loadAdmins() {
    const loading = $("#admins-loading");
    const adminsList = $("#admins-list");
    const invitesList = $("#invites-list");
    adminsList.replaceChildren();
    invitesList.replaceChildren();
    loading.hidden = false;
    try {
      const response = await API.listAdmins();
      const admins = Array.isArray(response.admins) ? response.admins : [];
      const invites = Array.isArray(response.invites) ? response.invites : [];
      admins.forEach((admin) => adminsList.append(makeAdminRow(admin)));
      invites.forEach((invite) => invitesList.append(makeInviteRow(invite)));
    } catch (error) { setNotice($("#admin-notice"), error.message || "โหลดรายชื่อผู้ดูแลไม่สำเร็จ", "error"); }
    finally { loading.hidden = true; }
  }

  const STATUS_COUNT_FIELDS = [
    ["held", "กำลังพัก"], ["due", "รอทำ"], ["failed", "ล้มเหลว"], ["stuck", "ติดค้าง"],
  ];

  function setStatusCounts(counts = {}) {
    STATUS_COUNT_FIELDS.forEach(([key]) => {
      const target = $(`[data-status-count="${key}"]`);
      if (!target) return;
      target.textContent = String(safeNonNegativeInteger(counts[key]));
    });
  }

  const CLEANUP_STAGE_TEXT = [
    ["SHEET_ARCHIVE_PURGE", "ล้างสำเนาในแท็บสำรองของ Sheet ไม่สำเร็จ"],
    ["SHEET_ARCHIVE_CHECKPOINT", "บันทึกความคืบหน้าในฐานข้อมูลไม่สำเร็จ"],
    ["SHEET_ARCHIVE", "ย้ายข้อมูลไปแท็บสำรองของ Sheet ไม่สำเร็จ"],
    ["SHEET_CHECKPOINT", "บันทึกความคืบหน้าในฐานข้อมูลไม่สำเร็จ"],
    ["SHEET_DELETE", "ลบแถวใน Sheet ไม่สำเร็จ"],
    ["DRIVE_CHECKPOINT", "บันทึกความคืบหน้าในฐานข้อมูลไม่สำเร็จ"],
    ["DRIVE_DELETE", "ลบไฟล์ใน Drive ไม่สำเร็จ"],
    ["HOLD_RESCHEDULE", "ตั้งเวลาพักงานไม่สำเร็จ"],
    ["JOB_COMPLETE", "ปิดงานในฐานข้อมูลไม่สำเร็จ"],
    ["WORKER_PRECHECK", "ตรวจงานก่อนเริ่มไม่สำเร็จ"],
  ];
  const CLEANUP_REASON_TEXT = [
    [/(^|:)attempt-limit(:|$)/, "ลองครบจำนวนครั้งแล้ว"],
    [/(^|:)SHEET_HEADER_MISMATCH(:|$)/, "หัวตาราง Sheet ไม่ตรง"],
    [/(^|:)invalid-file-id(:|$)/, "รหัสไฟล์ไม่ถูกต้อง"],
    [/(^|:)timeout(:|$)/, "หมดเวลารอ"],
    [/(^|:)network(:|$)/, "เครือข่ายขัดข้อง"],
    [/(^|:)http-5\d\d(:|$)/, "บริการ Google ขัดข้อง"],
    [/(^|:)google-unavailable(:|$)/, "บริการ Google ขัดข้อง"],
    [/(^|:)database(:|$)/, "ฐานข้อมูลขัดข้อง"],
  ];

  function cleanupErrorText(label) {
    const stage = CLEANUP_STAGE_TEXT.find(([prefix]) => label.startsWith(prefix));
    const reason = CLEANUP_REASON_TEXT.find(([pattern]) => pattern.test(label));
    const base = stage ? stage[1] : "งานลบไม่สำเร็จ";
    return reason ? `${base} (${reason[1]})` : base;
  }

  function makeStatusJobRow(job) {
    const row = element("article", "", "admin-row admin-status-job");
    if (job.id) row.dataset.statusJob = String(job.id);
    const main = element("div", "", "admin-row-main");
    const code = typeof job.parcelCode === "string" && job.parcelCode.trim() ? job.parcelCode : "งานลบ";
    const jobLabel = job.jobType === "parcel_deletion" ? "ลบแปลง" : job.jobType === "photo_deletion" ? "ลบรูป" : "งานลบ";
    main.append(element("p", `${code} · ${jobLabel}`, "admin-row-title"));
    const attempts = safeNonNegativeInteger(job.attempts);
    const remaining = safeNonNegativeInteger(job.remainingFileCount);
    main.append(element("p", `ลองแล้ว ${attempts} ครั้ง · เหลือไฟล์ ${remaining} · อัปเดต ${thaiDateTime(job.updatedAt)}`, "admin-row-meta"));
    main.append(element("span", job.status === "stuck" ? "ติดค้าง" : "ล้มเหลว", `admin-badge ${job.status === "stuck" ? "is-warning" : "is-danger"}`));
    if (typeof job.lastError === "string" && job.lastError) {
      main.append(element("p", cleanupErrorText(job.lastError), "admin-row-detail"));
      main.append(element("p", `รหัส ${job.lastError}`, "admin-row-meta"));
    }
    if (job.status === "failed" && job.id) {
      const actions = element("div", "", "admin-row-actions");
      const retry = actionButton("ลองใหม่", () => retryStatusJob(job, retry), "panel-button secondary", "redo");
      retry.dataset.retryJob = String(job.id);
      if (remaining > 0) {
        const outcome = element("p", "", "admin-row-detail");
        outcome.setAttribute("role", "status");
        outcome.hidden = true;
        main.append(outcome);
        const close = actionButton("ปิดงาน", () => closeStatusJob(job, close), "panel-button primary", "check");
        close.hidden = true;
        const check = actionButton("ตรวจรูป", () => checkStatusJob(job, check, close, outcome), "panel-button secondary");
        actions.append(check, close);
      }
      actions.append(retry);
      row.append(main, actions);
    } else row.append(main);
    return row;
  }

  const PHOTO_CHECK_TEXT = { missing: "ไม่พบรูปแล้ว", present: "รูปยังอยู่", unknown: "ตรวจไม่ได้" };

  async function checkStatusJob(job, button, close, outcome) {
    button.disabled = true;
    close.hidden = true;
    outcome.hidden = false;
    outcome.textContent = "กำลังตรวจรูป…";
    try {
      const { files = [], canClose } = await API.checkCleanupJobPhotos(job.id);
      const lines = files.map(({ number, result }) => `รูป ${number}: ${PHOTO_CHECK_TEXT[result] || PHOTO_CHECK_TEXT.unknown}`);
      if (canClose) lines.push("ไม่เหลือรูปให้ลบแล้ว ปิดงานได้");
      else if (files.some(({ result }) => result === "unknown")) lines.push("เชื่อมต่อ Drive ไม่แน่นอน ลองตรวจอีกครั้งภายหลัง");
      else lines.push("ยังมีรูปอยู่ใน Drive กดลองใหม่เพื่อลบ");
      outcome.textContent = lines.join("\n");
      close.hidden = !canClose;
    } catch (error) {
      outcome.textContent = error.message || "ตรวจรูปไม่สำเร็จ";
    } finally { button.disabled = false; }
  }

  async function closeStatusJob(job, button) {
    button.disabled = true;
    try {
      await API.closeCleanupJob(job.id);
      state.loaded.delete("log");
      setNotice($("#admin-notice"), "ปิดงานแล้ว", "success");
      await loadStatus();
    } catch (error) {
      setNotice($("#admin-notice"), error.message || "ปิดงานไม่สำเร็จ", "error");
      if (button.isConnected) button.disabled = false;
    }
  }

  async function retryStatusJob(job, button) {
    if (!job?.id || !button) return;
    button.disabled = true;
    try {
      await API.retryCleanupJob(job.id);
      state.loaded.delete("log");
      setNotice($("#admin-notice"), "ส่งงานกลับเข้าคิวแล้ว", "success");
      await loadStatus();
    } catch (error) {
      setNotice($("#admin-notice"), error.message || "ส่งงานกลับเข้าคิวไม่สำเร็จ", "error");
      if (button.isConnected) button.disabled = false;
    }
  }

  async function loadStatus() {
    const loading = $("#admin-status-loading");
    const empty = $("#admin-status-empty");
    const list = $("#admin-status-list");
    loading.hidden = false;
    empty.hidden = true;
    list.replaceChildren();
    try {
      const response = await API.getStatus();
      setStatusCounts(response.counts || {});
      const jobs = Array.isArray(response.jobs) ? response.jobs : [];
      jobs.forEach((job) => list.append(makeStatusJobRow(job)));
      empty.hidden = jobs.length > 0;
    } catch (error) {
      setNotice($("#admin-notice"), error.message || "โหลดสถานะระบบไม่สำเร็จ", "error");
      empty.hidden = true;
    } finally { loading.hidden = true; }
  }

  async function confirmRemoveAdmin(admin) {
    const result = root.Swal?.fire ? await root.Swal.fire({
      title: "นำผู้ดูแลออกหรือไม่",
      text: `นำ ${nameOf(admin)} ออกจากระบบผู้ดูแล`,
      icon: "warning", showCancelButton: true,
      confirmButtonText: "นำออก", cancelButtonText: "ยกเลิก",
      buttonsStyling: false,
      customClass: { popup: "admin-alert-popup", confirmButton: "panel-button danger", cancelButton: "panel-button secondary" },
    }) : { isConfirmed: false };
    if (!result.isConfirmed) return;
    try {
      await API.removeAdmin(admin.userId);
      setNotice($("#admin-notice"), "นำผู้ดูแลออกแล้ว", "success");
      await loadAdmins();
    } catch (error) { setNotice($("#admin-notice"), error.message || "นำผู้ดูแลออกไม่สำเร็จ", "error"); }
  }

  async function revokeInvite(hash) {
    const result = root.Swal?.fire ? await root.Swal.fire({
      title: "ยกเลิกคำเชิญนี้หรือไม่", showCancelButton: true,
      confirmButtonText: "ยกเลิกคำเชิญ", cancelButtonText: "กลับ",
      buttonsStyling: false,
      customClass: { popup: "admin-alert-popup", confirmButton: "panel-button danger", cancelButton: "panel-button secondary" },
    }) : { isConfirmed: false };
    if (!result.isConfirmed) return;
    try {
      await API.revokeInvite(hash);
      setNotice($("#admin-notice"), "ยกเลิกคำเชิญแล้ว", "success");
      await loadAdmins();
    } catch (error) { setNotice($("#admin-notice"), error.message || "ยกเลิกคำเชิญไม่สำเร็จ", "error"); }
  }

  function showInviteCode(result) {
    const code = typeof result.code === "string" ? result.code : "";
    if (!code || !root.Swal?.fire) {
      setNotice($("#admin-notice"), "สร้างคำเชิญแล้ว แต่ไม่สามารถแสดงรหัสได้ กรุณาติดต่อผู้ดูแลระบบ", "error");
      return;
    }
    root.Swal.fire({
      title: "รหัสเชิญผู้ดูแล",
      html: '<p id="admin-invite-warning">รหัสนี้จะแสดงครั้งเดียว กรุณาคัดลอกและส่งให้ผู้รับ</p><p id="admin-invite-code" class="admin-invite-code"></p><p id="admin-invite-expiry" class="admin-help"></p><button id="admin-invite-copy" class="panel-button secondary" type="button">คัดลอกรหัส</button>',
      showConfirmButton: true, confirmButtonText: "เสร็จสิ้น", buttonsStyling: false,
      customClass: { popup: "admin-alert-popup", confirmButton: "panel-button" },
      didOpen: (popup) => {
        $("#admin-invite-code", popup).textContent = code;
        $("#admin-invite-expiry", popup).textContent = result.expiresAt === null
          ? "ไม่หมดอายุ" : `หมดอายุ ${thaiDateTime(result.expiresAt)}`;
        const copy = $("#admin-invite-copy", popup);
        copy.addEventListener("click", async () => {
          try {
            await root.navigator.clipboard.writeText(code);
            copy.textContent = "คัดลอกแล้ว";
          } catch {
            const field = element("input", "", "admin-invite-copy-fallback");
            field.readOnly = true;
            field.value = code;
            field.setAttribute("aria-label", "รหัสเชิญสำหรับคัดลอก");
            $("#admin-invite-code", popup).replaceChildren(field);
            field.focus();
            field.select();
            copy.textContent = "เลือกข้อความเพื่อคัดลอก";
          }
        });
      },
    });
  }

  async function createInvite() {
    const button = $("#invite-create");
    button.disabled = true;
    try {
      const choice = await root.Swal.fire({
        title: "ระยะเวลาคำเชิญ",
        input: "select",
        inputLabel: "เลือกวันหมดอายุ",
        inputOptions: { 1: "1 วัน", 7: "7 วัน", 15: "15 วัน", 30: "30 วัน", permanent: "ไม่หมดอายุ" },
        inputValue: "7",
        showCancelButton: true,
        confirmButtonText: "สร้างคำเชิญ",
        cancelButtonText: "ยกเลิก",
        buttonsStyling: false,
        customClass: { popup: "admin-alert-popup", confirmButton: "panel-button", cancelButton: "panel-button secondary" },
      });
      if (!choice.isConfirmed) return;
      const response = await API.createInvite(choice.value === "permanent" ? null : Number(choice.value));
      showInviteCode(response);
      await loadAdmins();
    } catch (error) { setNotice($("#admin-notice"), error.message || "สร้างคำเชิญไม่สำเร็จ", "error"); }
    finally { button.disabled = false; }
  }

  async function submitClaim(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const button = $("button[type=submit]", form);
    button.disabled = true;
    setNotice($("#auth-notice"), "กำลังตรวจสอบรหัสเชิญ…");
    try {
      const code = String(new FormData(form).get("code") || "").trim();
      await API.claim(code);
      form.reset();
      state.loaded.clear();
      await loadSession();
      if (!$("#admin-shell").hidden) setNotice($("#admin-notice"), "เปิดใช้งานสิทธิ์ผู้ดูแลแล้ว", "success");
    } catch (error) {
      setNotice($("#auth-notice"), error.message || "รหัสเชิญไม่ถูกต้องหรือหมดอายุ กรุณาตรวจสอบแล้วลองใหม่", "error");
    } finally { button.disabled = false; }
  }

  function initNavigationIcons() {
    const icons = { parcels: "parcels", users: "user", log: "chart", trash: "trash", admins: "info", status: "check" };
    $$('[data-section]').forEach((button) => {
      const slot = $(".admin-nav-icon", button);
      const glyph = root.MapUiIcons?.create(icons[button.dataset.section]);
      if (slot && glyph) slot.replaceChildren(glyph);
    });
  }

  function bindEvents() {
    state.overview = root.AdminOverview.create({
      api: API, onSelect: (id) => highlightParcelRow(id, true),
      onDetails: openParcel, onSummary: renderTambonOptions, fillPopup: fillMapPopup,
      onError: (error) => setNotice($("#admin-notice"), error.message || "โหลดข้อมูลแปลงไม่สำเร็จ", "error"),
    });
    state.users = root.AdminUsers.create({ api: API, openParcel, thaiDateTime, detailRow, cropLabel });
    bindNavigation();
    $("#claim-form").addEventListener("submit", submitClaim);
    const parcelForm = $("#parcel-filter-form");
    const clear = $("#parcel-search-clear");
    const clearIcon = root.MapUiIcons?.create("close");
    if (clearIcon) clear.append(clearIcon);
    const refresh = root.AdminOverview.createDebounce(() => loadParcels(true));
    parcelForm.elements.q.addEventListener("input", () => {
      clear.hidden = !parcelForm.elements.q.value;
      state.parcelRequest?.abort();
      state.overview.cancel();
      refresh();
    });
    parcelForm.addEventListener("submit", (event) => { event.preventDefault(); refresh.now(); });
    parcelForm.elements.tambon.addEventListener("change", () => refresh.now());
    parcelForm.elements.crop.addEventListener("change", () => refresh.now());
    clear.addEventListener("click", () => {
      parcelForm.elements.q.value = "";
      clear.hidden = true;
      parcelForm.elements.q.focus();
      refresh.now();
    });
    $("#log-filter-form").addEventListener("submit", (event) => { event.preventDefault(); loadLog(true); });
    $("#parcel-more").addEventListener("click", () => loadParcels(false));
    $("#log-more").addEventListener("click", () => loadLog(false));
    $("#invite-create").addEventListener("click", createInvite);
    $("[data-close-dialog]").addEventListener("click", () => $("#parcel-dialog").close());
    $("#parcel-dialog").addEventListener("close", () => clearObjectUrls());
    const viewer = $("#photo-viewer");
    viewer.addEventListener("click", (event) => { if (event.target !== $("#photo-viewer-image")) viewer.close(); });
    viewer.addEventListener("close", () => {
      $("#photo-viewer-image").hidden = true;
      $("#photo-viewer-image").removeAttribute("src");
    });
    $("#auth-retry").addEventListener("click", () => {
      try { loginAgain(); } catch { showAuth("เชื่อมต่อ LINE ไม่สำเร็จ กรุณาลองใหม่", "error", true); }
    });
  }

  async function boot() {
    initNavigationIcons();
    bindEvents();
    const liffId = root.AdminLiffConfig?.liffId;
    if (typeof liffId !== "string" || !liffId.trim()) {
      showAuth("ยังไม่ได้ตั้งค่า LIFF สำหรับหน้าผู้ดูแล", "error");
      $("#auth-description").textContent = "กรุณาติดต่อผู้ดูแลระบบเพื่อเปิดใช้งานหน้านี้";
      $("#claim-form").hidden = true;
      return;
    }
    await beginLogin();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
})(typeof window !== "undefined" ? window : globalThis);

