(function (window, document) {
  let profile = null;
  let suggestions = [];
  const element = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  function reset() { profile = null; suggestions = []; }
  function getVerifiedSnapshot() {
    return profile && typeof profile.userId === "string"
      ? { userId: profile.userId, complete: profile.complete === true } : null;
  }
  window.addEventListener("pagehide", () => { suggestions = []; });
  function accept(next) {
    if (profile?.userId !== next.userId) suggestions = [];
    profile = next;
  }
  function nameInput(labelText, name, value = "") {
    const label = element("label", labelText);
    const input = element("input");
    input.type = "text"; input.name = name; input.value = value;
    input.maxLength = 120; input.required = true;
    input.autocomplete = "off";
    label.append(input);
    return { label, input };
  }
  async function ensure() {
    // Native modal keeps pointer and keyboard interaction out of the map until ready.
    const dialog = element("dialog", null, "user-profile-dialog");
    const title = element("h2", "ข้อมูลผู้ใช้งาน");
    title.id = "user-profile-title";
    dialog.setAttribute("aria-labelledby", title.id);
    const form = element("form");
    const hint = element("p", "กรอกชื่อ–นามสกุลของคุณ เพื่อระบุผู้บันทึกข้อมูล");
    const row = element("div", null, "parcel-owner-name-row");
    const first = nameInput("ชื่อ *", "firstName");
    const last = nameInput("นามสกุล *", "lastName");
    first.input.autocomplete = "given-name"; last.input.autocomplete = "family-name";
    row.append(first.label, last.label);
    const status = element("p", "กำลังตรวจสอบข้อมูลผู้ใช้งาน…");
    status.setAttribute("role", "status");
    const submit = element("button", "บันทึกและเริ่มใช้งาน", "panel-button");
    submit.type = "submit";
    const retry = element("button", "ลองอีกครั้ง", "panel-button secondary");
    retry.type = "button"; retry.hidden = true;
    row.hidden = true; submit.hidden = true;
    const actions = element("div", null, "user-profile-actions");
    actions.append(retry, submit);
    form.append(hint, row, status, actions); dialog.append(title, form);
    dialog.addEventListener("cancel", event => event.preventDefault());
    document.body.append(dialog); dialog.showModal();
    const unlockViewport = window.MapResize?.lockViewportHeight?.(dialog, window, { freezeTop: true });
    return new Promise(resolve => {
      const finish = () => { unlockViewport?.(); dialog.close(); dialog.remove(); resolve(profile); };
      const load = async () => {
        retry.hidden = true;
        status.textContent = "กำลังตรวจสอบข้อมูลผู้ใช้งาน…";
        try {
          accept((await window.MapApi.getUserProfile()).profile);
          if (profile.complete) { finish(); return; }
          first.input.value = profile.firstName; last.input.value = profile.lastName;
          row.hidden = false; submit.hidden = false; status.textContent = ""; first.input.focus();
        } catch {
          reset(); status.textContent = "ตรวจสอบข้อมูลผู้ใช้งานไม่สำเร็จ กรุณาลองอีกครั้ง"; retry.hidden = false;
        }
      };
      retry.addEventListener("click", load);
      form.addEventListener("submit", async event => {
        event.preventDefault();
        if (submit.disabled || !form.reportValidity()) return;
        submit.disabled = true; status.textContent = "กำลังบันทึกข้อมูลผู้ใช้งาน…";
        try {
          accept((await window.MapApi.saveUserProfile({ firstName: first.input.value.trim(), lastName: last.input.value.trim() })).profile);
          finish();
        } catch { status.textContent = "บันทึกไม่สำเร็จ กรุณาตรวจข้อมูลและลองอีกครั้ง"; }
        finally { submit.disabled = false; }
      });
      void load();
    });
  }
  function createOwnerField(initial = {}) {
    const root = element("fieldset", null, "parcel-owner-field parcel-form-section");
    root.append(element("legend", "ข้อมูลเจ้าของแปลง"));
    const role = element("select"); role.name = "recorderRole"; role.required = true;
    for (const [value, label] of [["", "เลือกผู้บันทึกข้อมูล"], ["owner", "เจ้าของแปลง"], ["officer", "เจ้าหน้าที่"]]) {
      const option = element("option", label); option.value = value; role.append(option);
    }
    const roleLabel = element("label", "ผู้บันทึกข้อมูล *"); roleLabel.append(role); root.append(roleLabel);
    role.value = initial.recorderRole || "";
    const row = element("div", null, "parcel-owner-name-row");
    const first = nameInput("ชื่อ *", "landownerFirstName", initial.landownerFirstName);
    const last = nameInput("นามสกุล *", "landownerLastName", initial.landownerLastName);
    row.append(first.label, last.label); root.append(row);
    const hint = element("p", "", "parcel-name-help"); root.append(hint);
    const list = element("div", null, "parcel-owner-suggestions");
    list.id = `owner-suggestions-${Math.random().toString(36).slice(2)}`;
    list.setAttribute("role", "listbox"); list.hidden = true;
    first.label.append(list);
    first.input.setAttribute("role", "combobox");
    first.input.setAttribute("aria-autocomplete", "list");
    first.input.setAttribute("aria-controls", list.id);
    let officerValues = { first: initial.landownerFirstName || "", last: initial.landownerLastName || "" };
    let previousRole = role.value;
    let matches = [], active = -1;
    const close = () => { list.hidden = true; first.input.setAttribute("aria-expanded", "false"); first.input.removeAttribute("aria-activedescendant"); active = -1; };
    const choose = item => { first.input.value = item.firstName; last.input.value = item.lastName; close(); last.input.focus(); };
    const show = () => {
      list.replaceChildren(); active = -1;
      matches = role.value === "officer" && first.input.value.trim()
        ? suggestions.filter(item => item.firstName.startsWith(first.input.value.trim())) : [];
      matches.forEach((item, index) => {
        const option = element("button", `${item.firstName} ${item.lastName}`);
        option.id = `${list.id}-${index}`; option.type = "button"; option.tabIndex = -1;
        option.setAttribute("role", "option"); option.setAttribute("aria-selected", "false");
        option.addEventListener("pointerdown", event => event.preventDefault());
        option.addEventListener("click", () => choose(item)); list.append(option);
      });
      list.hidden = !matches.length; first.input.setAttribute("aria-expanded", String(Boolean(matches.length)));
    };
    first.input.addEventListener("input", show);
    first.input.addEventListener("focus", show);
    first.input.addEventListener("blur", close);
    first.input.addEventListener("keydown", event => {
      if (event.key === "Escape") { event.stopPropagation(); close(); }
      if (["ArrowDown", "ArrowUp"].includes(event.key) && matches.length) {
        event.preventDefault(); active = (active + (event.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length;
        list.hidden = false; first.input.setAttribute("aria-expanded", "true");
        Array.from(list.children).forEach((node, i) => node.setAttribute("aria-selected", String(i === active)));
        first.input.setAttribute("aria-activedescendant", `${list.id}-${active}`);
      }
      if (event.key === "Enter" && !list.hidden && active >= 0) { event.preventDefault(); choose(matches[active]); }
    });
    const update = () => {
      close();
      if (previousRole === "officer") officerValues = { first: first.input.value, last: last.input.value };
      const selected = Boolean(role.value);
      row.hidden = !selected; hint.hidden = !selected;
      first.input.disabled = !selected; last.input.disabled = !selected;
      const own = role.value === "owner";
      first.input.value = own ? profile?.firstName || "" : officerValues.first;
      last.input.value = own ? profile?.lastName || "" : officerValues.last;
      first.input.readOnly = own; last.input.readOnly = own;
      hint.textContent = own ? "ใช้ชื่อจากข้อมูลผู้ใช้งานของคุณ" : "กรอกชื่อ–นามสกุลเจ้าของแปลงให้ครบ";
      previousRole = role.value;
    };
    role.addEventListener("change", update); update();
    return { element: root,
      read: () => ({ recorderRole: role.value, landownerFirstName: first.input.value.trim(), landownerLastName: last.input.value.trim() }),
      validate() {
        const missing = !role.value ? role : !first.input.value.trim() ? first.input : !last.input.value.trim() ? last.input : null;
        if (missing) { missing.focus(); return "กรุณาเลือกฐานะและระบุชื่อ–นามสกุลเจ้าของแปลงให้ครบ"; }
        return "";
      },
    };
  }
  function remember(parcel) {
    if (!profile?.complete || parcel.recorderRole !== "officer") return;
    const item = { firstName: parcel.landownerFirstName, lastName: parcel.landownerLastName };
    if (!item.firstName || !item.lastName || suggestions.some(value => value.firstName === item.firstName && value.lastName === item.lastName)) return;
    suggestions.push(item);
  }
  const ownerName = parcel => [parcel?.landownerFirstName, parcel?.landownerLastName].filter(Boolean).join(" ") || "ยังไม่ระบุ";
  window.MapUserProfile = { ensure, createOwnerField, remember, ownerName, reset, getVerifiedSnapshot };
})(window, document);
