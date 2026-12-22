(function (window) {
  "use strict";

  function userListMeta(user) {
    const values = [user.phone, user.district && `อ.${user.district}`,
      user.subdistrict && `ต.${user.subdistrict}`];
    return [...values.filter(Boolean), `${user.parcelCount ?? 0} แปลง`].join(" · ");
  }

  function create({ api, openParcel, thaiDateTime, detailRow, cropLabel }) {
    const section = document.querySelector("#section-users");
    const fields = [
      ["firstName", "ชื่อ"], ["lastName", "นามสกุล"], ["phone", "เบอร์โทร"],
      ["moo", "หมู่ที่"], ["village", "หมู่บ้าน"], ["subdistrict", "ตำบล"], ["district", "อำเภอ"],
    ];
    function node(tag, text, className) {
      const el = document.createElement(tag);
      if (text != null) el.textContent = String(text);
      if (className) el.className = className;
      return el;
    }
    function button(text, className, action) {
      const el = node("button", text, className);
      el.type = "button";
      el.addEventListener("click", action);
      return el;
    }
    function userName(user) {
      return [user.firstName, user.lastName].filter(Boolean).join(" ") || user.displayName || "ผู้ใช้ไม่มีชื่อ";
    }
    const heading = node("div", null, "admin-section-heading");
    heading.append(node("h2", "ผู้ใช้"));
    const filters = node("div", null, "admin-filters");
    const searchWrap = node("div", null, "admin-search-field admin-search-with-clear");
    const label = node("label", null, "admin-field");
    const search = node("input");
    search.id = "users-search";
    search.type = "search";
    search.placeholder = "ชื่อ นามสกุล ชื่อแสดงผล หรือเบอร์โทร";
    label.append(node("span", "ค้นหาผู้ใช้"), search);
    const clear = button("", "admin-search-clear", () => {
      search.value = "";
      clear.hidden = true;
      search.focus();
      applySearch();
    });
    clear.id = "users-search-clear";
    clear.hidden = true;
    clear.setAttribute("aria-label", "ล้างการค้นหา");
    const clearIcon = window.MapUiIcons?.create("close");
    if (clearIcon) clear.append(clearIcon);
    searchWrap.append(label, clear);
    filters.append(searchWrap);
    const notice = node("div", "", "admin-notice");
    notice.id = "users-notice";
    notice.setAttribute("role", "status");
    notice.hidden = true;
    const list = node("div", null, "admin-list admin-user-list");
    list.id = "users-list";
    const more = button("โหลดเพิ่มเติม", "panel-button secondary", () => fetchList(true));
    more.hidden = true;
    const dialog = node("dialog", null, "admin-dialog admin-user-detail");
    dialog.id = "users-detail";
    dialog.setAttribute("aria-labelledby", "users-detail-title");
    const frame = node("div", null, "admin-dialog-frame");
    const header = node("header", null, "admin-dialog-header");
    const title = node("h2", "รายละเอียดผู้ใช้");
    title.id = "users-detail-title";
    const close = button("×", "admin-dialog-close", () => dialog.close());
    close.setAttribute("aria-label", "ปิด");
    header.append(title, close);
    const body = node("div", null, "admin-dialog-body");
    frame.append(header, body);
    dialog.append(frame);
    section.replaceChildren(heading, filters, notice, list, more, dialog);

    let timer, listController, detailController, cursor, active = false;
    function message(text, error = false) {
      notice.textContent = text;
      notice.hidden = !text;
      notice.classList.toggle("is-error", error);
    }
    function rowFor(user) {
      return detailRow({
        title: userName(user), meta: userListMeta(user), label: "เปิดรายละเอียดผู้ใช้",
        badge: user.displayName && !user.firstName && !user.lastName ? "ยังไม่กรอกชื่อ" : "",
        action: () => showDetail(user.id),
      });
    }
    async function fetchList(append = false) {
      if (!active) return;
      listController?.abort();
      const controller = new AbortController();
      listController = controller;
      if (!append) {
        cursor = null;
        list.replaceChildren(node("p", "กำลังโหลดผู้ใช้…", "admin-loading"));
      }
      more.hidden = true;
      try {
        const result = await api.listUsers({ q: search.value.trim(), cursor: append ? cursor : null, signal: controller.signal });
        if (controller.signal.aborted || !active) return;
        const rows = (result.users || []).map(rowFor);
        if (!append) list.replaceChildren();
        list.append(...rows);
        if (!list.children.length) list.append(node("p", "ไม่พบผู้ใช้", "admin-empty"));
        cursor = result.nextCursor;
        more.hidden = !cursor;
      } catch (error) {
        if (controller.signal.aborted || !active) return;
        if (!append) list.replaceChildren();
        list.append(node("p", error.message || "โหลดผู้ใช้ไม่สำเร็จ", "admin-notice is-error"));
        more.hidden = !append || !cursor;
      }
    }
    function applySearch() {
      clearTimeout(timer);
      fetchList();
    }
    search.addEventListener("input", () => {
      clear.hidden = !search.value;
      clearTimeout(timer);
      listController?.abort();
      timer = setTimeout(applySearch, 300);
    });
    search.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        applySearch();
      }
    });
    function renderDetail(user, parcels) {
      const detail = detailController;
      const meta = node("dl", null, "admin-user-meta admin-detail-grid");
      for (const [label, value] of [
        ["ชื่อแสดงผล", user.displayName || "—"],
        ["สร้างเมื่อ", thaiDateTime(user.createdAt)],
        ["จำนวนแปลง", user.parcelCount ?? parcels.length],
      ]) meta.append(node("dt", label), node("dd", value));
      const form = node("form", null, "admin-user-form admin-edit-form");
      form.id = "users-form";
      const grid = node("div", null, "admin-user-fields");
      const inputs = {};
      const original = {};
      for (const [key, labelText] of fields) {
        const label = node("label", null, "admin-field");
        const input = node("input");
        input.name = key;
        input.type = key === "phone" ? "tel" : "text";
        input.value = user[key] == null ? "" : String(user[key]);
        original[key] = input.value;
        inputs[key] = input;
        label.append(node("span", labelText), input);
        grid.append(label);
      }
      const status = node("p", "", "admin-notice");
      status.setAttribute("role", "status");
      status.hidden = true;
      const actions = node("div", null, "admin-user-actions");
      const save = node("button", "บันทึกข้อมูลผู้ใช้", "panel-button");
      save.type = "submit";
      actions.append(save);
      form.append(grid, status, actions);
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (save.disabled) return;
        const changes = {};
        for (const [key] of fields) {
          const value = inputs[key].value.trim();
          if (value !== original[key].trim()) changes[key] = value;
        }
        if (!Object.keys(changes).length) {
          status.textContent = "ไม่มีข้อมูลที่เปลี่ยนแปลง";
          status.hidden = false;
          return;
        }
        if (["firstName", "lastName"].some((key) => key in changes && !changes[key])) {
          status.textContent = "กรุณากรอกชื่อและนามสกุลที่ต้องการแก้ไข";
          status.classList.add("is-error");
          status.hidden = false;
          return;
        }
        save.disabled = true;
        Object.values(inputs).forEach((input) => { input.disabled = true; });
        status.hidden = true;
        try {
          const result = await api.updateUser(user.id, changes);
          const text = result.sheetSyncFailed ? "บันทึกแล้ว Sheet จะอัปเดตภายหลัง" : "บันทึกข้อมูลผู้ใช้แล้ว";
          if (active) fetchList();
          if (!active || !dialog.open || detail.signal.aborted) return;
          renderDetail(result.user, parcels);
          const savedStatus = body.querySelector("[role=status]");
          savedStatus.textContent = text;
          savedStatus.hidden = false;
        } catch (error) {
          if (detail.signal.aborted) return;
          status.textContent = error.message || "บันทึกข้อมูลผู้ใช้ไม่สำเร็จ";
          status.classList.add("is-error");
          status.hidden = false;
        } finally {
          save.disabled = false;
          Object.values(inputs).forEach((input) => { input.disabled = false; });
        }
      });
      const parcelSection = node("div", null, "admin-user-parcels");
      parcelSection.id = "users-parcels";
      parcelSection.append(node("h3", "แปลงของผู้ใช้"));
      if (!parcels.length) parcelSection.append(node("p", "ยังไม่มีแปลง", "admin-empty"));
      for (const parcel of parcels) {
        const row = node("div", null, "admin-row");
        const main = node("div", null, "admin-row-main");
        main.append(node("p", parcel.parcelName || parcel.parcelCode || "แปลง", "admin-row-title"),
          node("p", [parcel.parcelCode, cropLabel(parcel.cropType), thaiDateTime(parcel.createdAt)].filter(Boolean).join(" · "), "admin-row-meta"));
        const actions = node("div", null, "admin-row-actions");
        actions.append(button("รายละเอียดแปลง", "panel-button secondary", () => {
          dialog.close();
          openParcel(parcel.id);
        }));
        row.append(main, actions);
        parcelSection.append(row);
      }
      body.replaceChildren(meta, form, parcelSection);
    }
    async function showDetail(id) {
      detailController?.abort();
      const controller = new AbortController();
      detailController = controller;
      body.replaceChildren(node("p", "กำลังโหลดรายละเอียด…", "admin-loading"));
      if (!dialog.open) dialog.showModal();
      try {
        const result = await api.getUser(id, { signal: controller.signal });
        if (!controller.signal.aborted && dialog.open) renderDetail(result.user, result.parcels || []);
      } catch (error) {
        if (!controller.signal.aborted) body.replaceChildren(node("p", error.message || "โหลดรายละเอียดไม่สำเร็จ", "admin-notice is-error"));
      }
    }
    dialog.addEventListener("close", () => detailController?.abort());
    function load() {
      active = true;
      message("");
      return fetchList();
    }
    function deactivate() {
      active = false;
      clearTimeout(timer);
      listController?.abort();
      detailController?.abort();
      if (dialog.open) dialog.close();
    }
    return { load, deactivate };
  }
  const exported = Object.freeze({ create, userListMeta });
  if (typeof module !== "undefined" && module.exports) module.exports = exported;
  if (window) window.AdminUsers = exported;
})(typeof window !== "undefined" ? window : null);
