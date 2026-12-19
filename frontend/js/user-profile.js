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
  function createProfileDialog({ preview = false } = {}) {
    // Native modal keeps pointer and keyboard interaction out of the map until ready.
    const dialog = element("dialog", null, "user-profile-dialog");
    const connecting = element("section", null, "user-profile-connecting");
    const spinner = element("span", null, "parcel-outbox-spinner");
    spinner.setAttribute("aria-hidden", "true");
    const connectTitle = element("h2", "กำลังเชื่อมต่อ FarmTech…");
    connectTitle.id = "user-profile-connect-title";
    const elapsed = element("p", null, "user-profile-elapsed");
    elapsed.hidden = true;
    const elapsedText = element("span");
    const elapsedHint = element("span", "ครั้งแรกหลังไม่มีคนใช้นาน อาจใช้เวลา 1–3 นาที", "user-profile-wake-note");
    elapsed.append(elapsedText, elapsedHint);
    const retry = element("button", "ลองอีกครั้ง", "panel-button secondary");
    retry.type = "button";
    retry.hidden = true;
    connecting.append(spinner, connectTitle, elapsed, retry);

    const title = element("h2", "ยินดีต้อนรับสู่ FarmTech");
    title.id = "user-profile-new-title";
    const form = element("form");
    const hint = element("p", "กรอกชื่อ–นามสกุลครั้งเดียว ใช้ระบุผู้บันทึกข้อมูลแปลง", "user-profile-hint");
    const row = element("div", null, "parcel-owner-name-row");
    const first = nameInput("ชื่อ *", "firstName");
    const last = nameInput("นามสกุล *", "lastName");
    first.input.autocomplete = "given-name"; last.input.autocomplete = "family-name";
    row.append(first.label, last.label);
    const status = element("p", "", "user-profile-save-status");
    status.setAttribute("role", "status");
    const note = element("p", "โหมดตัวอย่าง (dev) — ไม่บันทึกข้อมูล", "user-profile-preview-note");
    const submit = element("button", "บันทึกและเริ่มใช้งาน", "panel-button");
    submit.type = "submit";
    const actions = element("div", null, "user-profile-actions");
    actions.append(submit);
    form.append(hint, row, status);
    if (preview) form.append(note);
    form.append(actions);

    dialog.setAttribute("aria-labelledby", connectTitle.id);
    dialog.addEventListener("cancel", event => event.preventDefault());
    connecting.hidden = false;
    dialog.append(connecting);
    document.body.append(dialog);
    dialog.showModal();
    // The frozen top is measured for the current content; re-measure after every phase
    // switch (before any focus opens the keyboard) so a taller phase stays on screen.
    let unlockViewport = null;
    const relockViewport = () => {
      unlockViewport?.();
      unlockViewport = window.MapResize?.lockViewportHeight?.(dialog, window, { freezeTop: true }) || null;
    };
    relockViewport();
    let openedAt = Date.now();
    let elapsedTimer = null;
    let previewTimer = null;
    let retryTimer = null;
    let closed = false;

    const stopElapsed = () => {
      if (elapsedTimer !== null) clearInterval(elapsedTimer);
      elapsedTimer = null;
    };
    const clearRetry = () => {
      if (retryTimer !== null) clearTimeout(retryTimer);
      retryTimer = null;
    };
    const updateElapsed = () => {
      const seconds = Math.max(0, Math.floor((Date.now() - openedAt) / 1000));
      if (seconds < 5) return;
      elapsed.hidden = false;
      elapsedText.textContent = `เซิร์ฟเวอร์กำลังเริ่มทำงาน (${seconds} วิ) `;
    };
    const startConnecting = () => {
      if (closed) return openedAt;
      clearRetry();
      openedAt = Date.now();
      stopElapsed();
      spinner.hidden = false;
      connectTitle.textContent = "กำลังเชื่อมต่อ FarmTech…";
      elapsed.hidden = true;
      elapsedText.textContent = "";
      retry.hidden = true;
      dialog.replaceChildren(connecting);
      dialog.setAttribute("aria-labelledby", connectTitle.id);
      relockViewport();
      updateElapsed();
      elapsedTimer = setInterval(updateElapsed, 1000);
      return openedAt;
    };
    const showError = () => {
      if (closed) return;
      clearRetry();
      stopElapsed();
      spinner.hidden = true;
      elapsed.hidden = true;
      connectTitle.textContent = "เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาลองอีกครั้ง";
      retry.hidden = false;
      dialog.replaceChildren(connecting);
      dialog.setAttribute("aria-labelledby", connectTitle.id);
      relockViewport();
    };
    const showProfile = ({ focus = true } = {}) => {
      if (closed) return;
      clearRetry();
      stopElapsed();
      first.input.value = preview ? "" : profile?.firstName || "";
      last.input.value = preview ? "" : profile?.lastName || "";
      status.textContent = "";
      dialog.replaceChildren(title, form);
      dialog.setAttribute("aria-labelledby", title.id);
      relockViewport();
      if (focus) first.input.focus();
    };
    const close = () => {
      closed = true;
      clearRetry();
      stopElapsed();
      if (previewTimer !== null) clearTimeout(previewTimer);
      previewTimer = null;
      unlockViewport?.();
      unlockViewport = null;
      dialog.close();
      dialog.remove();
    };
    dialog.addEventListener("close", () => {
      if (closed) return;
      closed = true;
      clearRetry();
      stopElapsed();
      unlockViewport?.();
      unlockViewport = null;
    });

    return { dialog, form, first, last, status, submit, retry, startConnecting, showError, showProfile, close,
      isClosed: () => closed,
      scheduleRetry(callback, delay) {
        clearRetry();
        retryTimer = setTimeout(() => { retryTimer = null; callback(); }, delay);
      },
      setPreviewTimer(callback) { previewTimer = setTimeout(callback, 2000); } };
  }

  function ensure() {
    return new Promise(resolve => {
      const session = createProfileDialog();
      const finish = () => { session.close(); resolve(profile); };
      const load = async () => {
        if (session.isClosed()) return;
        const startedAt = session.startConnecting();
        try {
          await window.MapLiffMode.getCurrentIdToken();
        } catch {
          if (!session.isClosed()) { reset(); session.showError(); }
          return;
        }
        if (session.isClosed()) return;
        if (Date.now() - startedAt >= 180000) { reset(); session.showError(); return; }
        for (;;) {
          if (session.isClosed()) return;
          try {
            accept((await window.MapApi.getUserProfile()).profile);
            if (session.isClosed()) return;
            if (profile.complete) { finish(); return; }
            session.showProfile();
            return;
          } catch (error) {
            if (session.isClosed()) return;
            const statusCode = error?.statusCode;
            const hasNumericStatus = typeof statusCode === "number" && Number.isFinite(statusCode);
            const retryable = hasNumericStatus
              ? statusCode === 429 || (statusCode >= 500 && statusCode <= 599)
              : ["TypeError", "AbortError"].includes(error?.name);
            const remaining = 180000 - (Date.now() - startedAt);
            if (!retryable || remaining <= 0) {
              reset();
              session.showError();
              return;
            }
            await new Promise(done => session.scheduleRetry(done, Math.min(5000, remaining)));
            if (session.isClosed()) return;
            if (Date.now() - startedAt >= 180000) {
              reset();
              session.showError();
              return;
            }
          }
        }
      };
      session.retry.addEventListener("click", load);
      session.form.addEventListener("submit", async event => {
        event.preventDefault();
        if (session.submit.disabled || !session.form.reportValidity()) return;
        session.submit.disabled = true; session.status.textContent = "กำลังบันทึกข้อมูลผู้ใช้งาน…";
        try {
          accept((await window.MapApi.saveUserProfile({ firstName: session.first.input.value.trim(), lastName: session.last.input.value.trim() })).profile);
          finish();
        } catch { session.status.textContent = "บันทึกไม่สำเร็จ กรุณาตรวจข้อมูลและลองอีกครั้ง"; }
        finally { session.submit.disabled = false; }
      });
      void load();
    });
  }

  function previewNewUser() {
    if (window.DevNetworkToggle?.isToggleEnabled(window.location.hostname, window.location.search) !== true) return null;
    return new Promise(resolve => {
      const session = createProfileDialog({ preview: true });
      session.startConnecting();
      session.setPreviewTimer(() => session.showProfile({ focus: false }));
      session.form.addEventListener("submit", event => {
        event.preventDefault();
        session.first.input.value = session.first.input.value.trim();
        session.last.input.value = session.last.input.value.trim();
        if (session.submit.disabled || !session.form.reportValidity()) return;
        session.close();
        resolve(null);
      });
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
  window.MapUserProfile = { ensure, previewNewUser, createOwnerField, remember, ownerName, reset, getVerifiedSnapshot };
})(window, document);
