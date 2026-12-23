(function (window, document) {
  const formatters = window.MapFormatters;
  const uiIcons = window.MapUiIcons || {
    create() {
      const icon = document.createElement("span");
      icon.setAttribute("aria-hidden", "true");
      return icon;
    },
    setActionLabel(element, text) {
      element.textContent = text;
      return element;
    },
    setChevron(element, isExpanded) {
      element.textContent = isExpanded ? "⌃" : "⌄";
      return element;
    },
  };
  const TEXT = {
    saveParcel: "บันทึกแปลง",
    myParcels: "แปลงของฉัน",
    parcelName: "ชื่อแปลง",
    cropType: "ชนิดพืช",
    riceVariety: "พันธุ์",
    plantingDate: "วันที่ปลูก",
    note: "หมายเหตุ",
    cancel: "ยกเลิก",
    saving: "กำลังบันทึก...",
    saved: "บันทึกแปลงเรียบร้อย",
    saveFailed: "ไม่สามารถบันทึกแปลงได้ กรุณาลองใหม่",
    loading: "กำลังโหลดแปลง...",
    empty: "ยังไม่มีแปลงที่บันทึก",
    noResults: "ไม่พบแปลงที่ตรงกับคำค้น",
    loadFailed: "ไม่สามารถโหลดข้อมูลแปลงได้",
    partialMapLoad: "บางแปลงไม่สามารถแสดงบนแผนที่ได้",
    analyzing: "กำลังวิเคราะห์...",
    authRequired: "กรุณาเปิดระบบผ่าน LINE ใหม่อีกครั้ง",
    notFound: "ไม่พบแปลงนี้หรือไม่มีสิทธิ์เข้าถึง",
    lineOnly: "ฟังก์ชันบันทึกแปลงใช้งานผ่าน LINE เท่านั้น",
    edit: "แก้ไขข้อมูล",
    editBoundary: "แก้ไขขอบเขต",
    update: "บันทึกแก้ไข",
    updating: "กำลังบันทึก...",
    updated: "บันทึกข้อมูลแปลงเรียบร้อย",
    deleteTitle: "ลบแปลง",
    delete: "ลบแปลง",
    deleting: "กำลังลบ...",
    deleted: "ลบแปลงเรียบร้อย",
    deleteNote: "เมื่อลบแล้วจะไม่สามารถเรียกคืนได้",
    openUnsavedConfirm:
      "มีแปลงที่ยังไม่ได้บันทึก ต้องการเปิดแปลงที่บันทึกไว้หรือไม่",
  };
  const CROP_OPTIONS = [
    { value: "rice", label: "ข้าว" },
    { value: "maize", label: "ข้าวโพด" },
  ];
  const UPLOAD_STAGES = {
    PARCEL_SAVED: "บันทึกข้อมูลแปลงสำเร็จ",
    IMAGE_PREPARING: "กำลังเตรียมรูปภาพ...",
    IMAGE_PREPARED: "เตรียมรูปภาพสำเร็จ",
    REQUEST_STARTING: "กำลังเชื่อมต่อเซิร์ฟเวอร์...",
    WAITING_FOR_SERVER: "กำลังรอการตอบกลับจากเซิร์ฟเวอร์...",
    UPLOAD_SUCCESS: "อัปโหลดรูปภาพสำเร็จ",
    UPLOAD_FAILED: "อัปโหลดรูปภาพไม่สำเร็จ",
  };
  const FAILURE_BOUNDARIES = {
    NETWORK_NO_RESPONSE: "การเชื่อมต่อ Browser → Server",
    REQUEST_ABORTED: "การเชื่อมต่อ Browser → Server",
    BACKEND_HTTP_ERROR: "เซิร์ฟเวอร์",
    REQUEST_RECEIVED: "เซิร์ฟเวอร์",
    AUTH_VERIFIED: "การยืนยันตัวตน",
    MULTIPART_PARSED: "ข้อมูลรูปภาพ",
    PARCEL_LOOKUP: "ข้อมูลแปลง",
    PARCEL_VERIFIED: "ข้อมูลแปลง",
    IMAGE_VALIDATION: "การตรวจสอบรูปภาพ",
    IMAGE_PROCESSED: "การประมวลผลรูปภาพ",
    SHEET_CHECK: "Google Sheet",
    DRIVE_UPLOAD: "Google Drive / Apps Script",
    SHEET_UPDATE: "Google Sheet",
  };
  const FAILURE_DETAILS = {
    NETWORK_NO_RESPONSE: "ไม่ได้รับการตอบกลับจากเซิร์ฟเวอร์",
    REQUEST_ABORTED: "คำขออัปโหลดถูกยกเลิก",
    APPS_SCRIPT_TIMEOUT: "บริการจัดเก็บรูปภาพไม่ตอบกลับภายในเวลาที่กำหนด",
    APPS_SCRIPT_NETWORK_ERROR: "บริการจัดเก็บรูปภาพขัดข้อง",
    APPS_SCRIPT_REJECTED: "บริการจัดเก็บรูปภาพปฏิเสธคำขอ",
    APPS_SCRIPT_HTTP_ERROR: "บริการจัดเก็บรูปภาพขัดข้อง",
    APPS_SCRIPT_INVALID_RESPONSE: "บริการจัดเก็บรูปภาพส่งข้อมูลไม่ถูกต้อง",
    DRIVE_NOT_CONFIGURED: "บริการจัดเก็บรูปภาพยังไม่พร้อมใช้งาน",
    DRIVE_UPLOAD_ERROR: "บริการจัดเก็บรูปภาพขัดข้อง",
    SHEET_READ_ERROR: "ไม่สามารถตรวจสอบข้อมูลรูปภาพได้",
    SHEET_UPDATE_ERROR: "ไม่สามารถบันทึกข้อมูลรูปภาพได้",
    SHEET_HEADER_MISMATCH: "รูปแบบตารางข้อมูลรูปภาพไม่ตรงตามที่กำหนด",
    IMAGE_CONFLICT: "ข้อมูลรูปภาพแปลงขัดแย้งกัน",
    AUTH_REQUIRED: "กรุณาเปิดระบบผ่าน LINE ใหม่อีกครั้ง",
    PARCEL_NOT_FOUND: "ไม่พบแปลงนี้หรือไม่มีสิทธิ์เข้าถึง",
    IMAGE_TOO_LARGE: "รูปภาพมีขนาดใหญ่เกิน 12 MB",
    IMAGE_UNSUPPORTED: "ไม่รองรับไฟล์รูปภาพนี้",
    INVALID_UPLOAD: "ข้อมูลรูปภาพไม่ถูกต้อง",
    UPLOAD_FAILED: "ไม่สามารถอัปโหลดรูปภาพได้",
    BACKEND_HTTP_ERROR: "เซิร์ฟเวอร์ไม่สามารถดำเนินการได้",
  };

  let handlers = {};
  let liffReady = false;
  let listRevision = 0;
  let lastFocusedElement = null;
  let cachedParcels = [];
  let expandedSavedParcelId = null;
  let focusedSavedParcelId = null;
  let myParcelsSearchTerm = "";
  let activeListRequest = null;
  let myParcelsOffline = false;

  function createElement(tagName, className, text) {
    const element = document.createElement(tagName);
    if (className) {
      element.className = className;
    }
    if (text !== undefined) {
      element.textContent = text;
    }
    return element;
  }

  function isLiffEnabled() {
    return Boolean(window.MapLiffMode && window.MapLiffMode.isEnabled());
  }

  function setStatus(element, message, tone) {
    if (!element) {
      return;
    }
    element.textContent = message || "";
    element.hidden = !message;
    element.classList.toggle("is-error", tone === "error");
    element.classList.toggle("is-success", tone === "success");
    element.classList.toggle("is-warning", tone === "warning");
  }

  function isTransportError(error) {
    return !Number.isInteger(error?.statusCode);
  }

  function getFriendlyError(error) {
    if (isTransportError(error)) {
      return TEXT.loadFailed;
    }
    if (error && error.statusCode === 401) {
      return TEXT.authRequired;
    }
    if (error && error.statusCode === 404) {
      return TEXT.notFound;
    }
    return error && error.message ? error.message : TEXT.loadFailed;
  }

  function syncMyParcelsButton() {
    const hasSavedParcels =
      isLiffEnabled() && liffReady && Array.isArray(cachedParcels) && cachedParcels.length > 0;
    handlers.onSavedParcelAvailabilityChange?.(hasSavedParcels);
  }

  function closeSheet(sheet) {
    if (!sheet) {
      return;
    }
    if (sheet.photoEditor?.busy || (sheet.photoEditor?.operationId && !sheet.photoEditCompleted)) return;
    sheet.photoEditor?.dispose();
    sheet._onClose?.();
    sheet._unlockViewport?.();
    sheet.remove();
    if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
      lastFocusedElement.focus({ preventScroll: true });
    }
    lastFocusedElement = null;
  }

  function createSheet(id, title) {
    const existing = document.getElementById(id);
    if (existing) {
      existing._unlockViewport?.();
      existing.remove();
    }

    lastFocusedElement = document.activeElement;
    const backdrop = createElement("div", "parcel-sheet-backdrop");
    backdrop.id = id;
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    const sheet = createElement("section", "parcel-sheet");
    const header = createElement("header", "parcel-sheet-header");
    header.appendChild(createElement("h2", null, title));
    const closeButton = createElement("button", "panel-close panel-icon-action panel-close-icon");
    closeButton.replaceChildren(uiIcons.create("close"));
    closeButton.type = "button";
    closeButton.setAttribute("aria-label", "ปิด");
    closeButton.title = "ปิด";
    closeButton.addEventListener("click", () => closeSheet(backdrop));
    header.appendChild(closeButton);
    const body = createElement("div", "parcel-sheet-body");
    sheet.append(header, body);
    backdrop.appendChild(sheet);
    backdrop.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeSheet(backdrop);
      }
    });
    document.body.appendChild(backdrop);
    backdrop._unlockViewport = window.MapResize?.lockViewportHeight?.(backdrop, window);
    closeButton.focus({ preventScroll: true });
    return { backdrop, body, closeButton };
  }

  function showLineOnlyMessage() {
    const { body } = createSheet("parcel-line-only-sheet", TEXT.saveParcel);
    const status = createElement("p", "parcel-sheet-status is-error", TEXT.lineOnly);
    status.setAttribute("aria-live", "polite");
    body.appendChild(status);
  }

  function createField(form, id, labelText, input) {
    const label = createElement("label", "parcel-form-field");
    label.setAttribute("for", id);
    label.appendChild(createElement("span", null, labelText));
    input.id = id;
    label.appendChild(input);
    form.appendChild(label);
    return input;
  }

  function normalizeMetadataFromForm(form) {
    return {
      parcelName: form.elements.parcelName.value.trim(),
      cropType: form.elements.cropType.value.trim(),
      riceVariety: form.elements.riceVariety.value.trim(),
      plantingDate: form.elements.plantingDate.value,
      note: form.elements.note.value.trim(),
      ...window.MapParcelWater.read(form),
    };
  }

  function createParcelForm({ idPrefix, title, confirmText, parcel, onSubmit }) {
    const { backdrop, body, closeButton } = createSheet(`${idPrefix}-sheet`, title);
    body.classList.add("parcel-form-body");
    const form = createElement("form", "parcel-form");
    form.id = `${idPrefix}-form`;
    const fields = createElement("div", "parcel-form-fields");
    const cultivationGroup = createElement("section", "parcel-form-section");
    cultivationGroup.appendChild(createElement("h4", "parcel-form-section-title", "ข้อมูลแปลงและการเพาะปลูก"));
    const attachmentsGroup = createElement("section", "parcel-form-section");
    attachmentsGroup.appendChild(createElement("h4", "parcel-form-section-title", "รูปภาพและหมายเหตุ"));
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.name = "parcelName";
    nameInput.required = true;
    nameInput.maxLength = 120;
    nameInput.value = parcel?.parcelName || parcel?.name || "";
    createField(cultivationGroup, `${idPrefix}-name`, TEXT.parcelName, nameInput);

    const cropSelect = document.createElement("select");
    cropSelect.name = "cropType";
    cropSelect.required = true;
    CROP_OPTIONS.forEach((option) => {
      const element = document.createElement("option");
      element.value = option.value;
      element.textContent = option.label;
      cropSelect.appendChild(element);
    });
    cropSelect.value = parcel?.cropType || "rice";
    createField(cultivationGroup, `${idPrefix}-crop`, TEXT.cropType, cropSelect);

    const riceInput = document.createElement("input");
    riceInput.type = "text";
    riceInput.name = "riceVariety";
    riceInput.maxLength = 120;
    riceInput.value = parcel?.riceVariety || "";
    createField(cultivationGroup, `${idPrefix}-rice-variety`, TEXT.riceVariety, riceInput);

    const dateInput = document.createElement("input");
    dateInput.type = "date";
    dateInput.name = "plantingDate";
    dateInput.value = parcel?.plantingDate || "";
    createField(cultivationGroup, `${idPrefix}-planting-date`, TEXT.plantingDate, dateInput);
    const ownerField = window.MapUserProfile.createOwnerField(parcel || {});
    fields.append(ownerField.element, cultivationGroup);
    const waterField = window.MapParcelWater.create(parcel || {});
    fields.appendChild(waterField.element);

    let cancelButton;
    let submitButton;
    const photoEditor = idPrefix === "parcel-edit" ? window.MapSavedPhotoEdit.create(parcel,
      ({ busy, operationId, loading, loadFailed }) => {
      closeButton.disabled = busy || Boolean(operationId);
      if (cancelButton) cancelButton.disabled = busy || Boolean(operationId);
      if (submitButton) submitButton.disabled = busy || loading || loadFailed;
    }) : null;
    if (photoEditor) {
      backdrop.photoEditor = photoEditor;
      attachmentsGroup.appendChild(photoEditor.element);
    }

    const noteInput = document.createElement("textarea");
    noteInput.name = "note";
    noteInput.maxLength = 5000;
    noteInput.value = parcel?.note || "";
    createField(attachmentsGroup, `${idPrefix}-note`, TEXT.note, noteInput);

    fields.appendChild(attachmentsGroup);

    const status = createElement("p", "parcel-sheet-status");
    status.id = `${idPrefix}-status`;
    status.hidden = true;
    status.setAttribute("aria-live", "polite");
    status.setAttribute("role", "status");

    const actions = createElement("div", "parcel-sheet-actions");
    cancelButton = closeButton;
    submitButton = createElement("button", "panel-button", confirmText);
    uiIcons.setActionLabel(submitButton, confirmText, "save");
    submitButton.type = "submit";
    submitButton.disabled = Boolean(photoEditor);
    actions.append(submitButton);

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const metadata = { ...normalizeMetadataFromForm(form), ...ownerField.read() };
      const ownerError = ownerField.validate();
      if (ownerError) { setStatus(status, ownerError, "error"); return; }
      const waterError = waterField.validate();
      if (waterError) {
        setStatus(status, waterError, "error");
        return;
      }
      if (!metadata.parcelName) {
        setStatus(status, "กรุณาระบุชื่อแปลง", "error");
        nameInput.focus();
        return;
      }

      submitButton.disabled = true;
      cancelButton.disabled = true;
      setStatus(status, idPrefix === "parcel-save" ? TEXT.saving : TEXT.updating);
      let progress;
      let savedResult;
      const reportProgress = message => { setStatus(status, message); progress?.update(message); };

      try {
        if (idPrefix === "parcel-edit") {
          closeButton.disabled = true;
          progress = window.MapUi.createParcelSaveProgress({ editing: true });
        }
        if (photoEditor) {
          const patch = {};
          ["parcelName", "cropType", "riceVariety", "plantingDate", "note"].forEach((key) => {
            if ((metadata[key] || "") !== (parcel[key] || "")) patch[key] = metadata[key] || "";
          });
          if (JSON.stringify([...metadata.waterSources].sort()) !== JSON.stringify([...(parcel.waterSources || [])].sort()) ||
              (metadata.waterSourceOther || "") !== (parcel.waterSourceOther || "")) {
            patch.waterSources = metadata.waterSources;
            patch.waterSourceOther = metadata.waterSourceOther;
          }
          if (["recorderRole", "landownerFirstName", "landownerLastName"].some(key => (metadata[key] || "") !== (parcel[key] || ""))) {
            Object.assign(patch, ownerField.read());
          }
          const updated = await photoEditor.save(patch, reportProgress);
          savedResult = updated;
          await onSubmit(updated);
          backdrop.photoEditCompleted = true;
          closeButton.disabled = false;
        } else {
          await onSubmit(metadata, (message) => setStatus(status, message));
        }
        setStatus(status, idPrefix === "parcel-save" ? TEXT.saved : TEXT.updated, "success");
        if (progress) {
          await progress.finish("success", TEXT.updated, { editing: true, parcelSaved: true,
            parcelName: savedResult?.parcelName || metadata.parcelName, photoCount: savedResult?.images?.length || 0 });
          closeSheet(backdrop);
        } else window.setTimeout(() => closeSheet(backdrop), 700);
      } catch (error) {
        if (progress) await progress.finish(error.partialSuccess || savedResult ? "partial" : "error",
          savedResult ? "ข้อมูลแปลงบันทึกแล้ว แต่แสดงผลต่อไม่สำเร็จ กรุณาเปิดแปลงอีกครั้ง"
            : error.partialSuccess ? error.message : getFriendlyError(error));
        closeButton.disabled = Boolean(photoEditor?.operationId);
        submitButton.disabled = Boolean(photoEditor?.loadFailed);
        cancelButton.disabled = Boolean(photoEditor?.operationId);
        setStatus(
          status,
          error.partialSuccess ? error.message : idPrefix === "parcel-save" ? TEXT.saveFailed : getFriendlyError(error),
          "error",
        );
      }
    });

    const footer = createElement("div", "parcel-form-footer");
    footer.append(status, actions);
    form.append(fields, footer);
    body.appendChild(form);
    nameInput.focus({ preventScroll: true });
    nameInput.select();
    return backdrop;
  }

  function openSaveSheet(parcel, onSubmit) {
    const { backdrop, body } = createSheet("parcel-save-sheet", TEXT.saveParcel);
    const summary = createElement("dl", "parcel-save-summary");
    const values = [
      [TEXT.parcelName, parcel.name],
      [TEXT.cropType, CROP_OPTIONS.find((option) => option.value === parcel.cropType)?.label || parcel.cropType],
      [TEXT.riceVariety, parcel.riceVariety],
      [TEXT.plantingDate, parcel.plantingDate],
      ["รูปภาพ", `${parcel.photos?.length || 0}/5 รูป`],
      [TEXT.note, parcel.note],
      ["ชื่อ–นามสกุล", window.MapUserProfile.ownerName(parcel)],
      ["การใช้น้ำในแปลง", window.MapParcelWater.format(parcel)],
    ];
    values.forEach(([label, value]) => {
      summary.append(createElement("dt", null, label), createElement("dd", null, value || "-"));
    });
    const status = createElement("p", "parcel-sheet-status");
    status.id = "parcel-save-status";
    status.hidden = true;
    status.setAttribute("aria-live", "polite");
    const diagnostic = createElement("section", "parcel-upload-diagnostic");
    diagnostic.hidden = true;
    diagnostic.setAttribute("aria-live", "polite");
    diagnostic.appendChild(createElement("h3", null, "สถานะระบบ"));
    const steps = createElement("div", "parcel-upload-steps");
    const failure = createElement("p", "parcel-upload-failure");
    failure.hidden = true;
    diagnostic.append(steps, failure);
    const completed = new Set();
    let active = "";
    function renderDiagnostic(event) {
      if (!event || !UPLOAD_STAGES[event.stage]) return;
      diagnostic.hidden = false;
      if (event.stage === "UPLOAD_FAILED") {
        active = event.stage;
        const error = event.error || {};
        const stage = Object.hasOwn(FAILURE_BOUNDARIES, error.diagnosticStage)
          ? error.diagnosticStage : "BACKEND_HTTP_ERROR";
        const code = Object.hasOwn(FAILURE_DETAILS, error.diagnosticCode)
          ? error.diagnosticCode : "UPLOAD_FAILED";
        const requestId = /^[A-F0-9]{8}$/.test(error.requestId || "") ? error.requestId : "ไม่มี";
        failure.textContent = `จุดที่เกิดปัญหา: ${FAILURE_BOUNDARIES[stage]}\n` +
          `รายละเอียด: ${FAILURE_DETAILS[code]}\nรหัสตรวจสอบ: ${requestId}`;
        failure.hidden = false;
      } else if (event.stage === "IMAGE_PREPARING" || event.stage === "REQUEST_STARTING" ||
        event.stage === "WAITING_FOR_SERVER") {
        active = event.stage;
      } else {
        completed.add(event.stage);
        active = "";
        failure.hidden = true;
      }
      steps.replaceChildren();
      for (const stage of completed) {
        steps.appendChild(createElement("p", null, `✓ ${UPLOAD_STAGES[stage]}`));
      }
      if (active) steps.appendChild(createElement("p", null,
        `${active === "UPLOAD_FAILED" ? "✕" : "•"} ${UPLOAD_STAGES[active]}`));
      if (event.stage === "UPLOAD_SUCCESS") {
        steps.appendChild(createElement("p", null, "✓ เซิร์ฟเวอร์ตอบกลับสำเร็จ"));
        steps.appendChild(createElement("p", null, "✓ บันทึกข้อมูลรูปภาพสำเร็จ"));
      }
    }
    const actions = createElement("div", "parcel-sheet-actions");
    const cancel = createElement("button", "panel-button secondary", TEXT.cancel);
    cancel.type = "button";
    cancel.addEventListener("click", () => closeSheet(backdrop));
    const confirm = createElement("button", "panel-button", TEXT.saveParcel);
    confirm.type = "button";
    confirm.addEventListener("click", async () => {
      cancel.disabled = true;
      confirm.disabled = true;
      setStatus(status, TEXT.saving);
      try {
        const result = await onSubmit((message, event) => {
          setStatus(status, message);
          renderDiagnostic(event);
        });
        if (result?.partialSuccess) {
          closeSheet(backdrop);
          openMyParcelsSheet({ focusParcelId: result.parcel.id, notice: result.message });
          return;
        }
        setStatus(status, TEXT.saved, "success");
        window.setTimeout(() => closeSheet(backdrop), 700);
      } catch (error) {
        cancel.disabled = false;
        confirm.disabled = false;
        setStatus(status, error.partialSuccess ? error.message : TEXT.saveFailed, "error");
        if (error.diagnostic && failure.hidden) {
          renderDiagnostic({ stage: "UPLOAD_FAILED", error: error.diagnostic });
        }
      }
    });
    actions.append(cancel, confirm);
    body.append(summary, status, diagnostic, actions);
    return backdrop;
  }

  function openEditSheet(parcel, onSubmit) {
    return createParcelForm({
      idPrefix: "parcel-edit",
      title: TEXT.edit,
      confirmText: TEXT.update,
      parcel,
      onSubmit,
    });
  }

  function renderSaveAction(parcel, options = {}) {
    document.getElementById("mobile-parcel-save-button")?.remove();

    if (!isLiffEnabled() || !liffReady || !parcel) {
      return;
    }

    const panel = document.getElementById("result-panel");
    const header = panel?.querySelector(".panel-header");
    if (!header || parcel.analysisStatus !== "success") {
      return;
    }

    const state = window.MapParcelState.ensurePersistenceState(parcel);
    const pendingPhotos = parcel.photos?.some((photo) => !photo.image);
    if (state.saveState === "saved" && !pendingPhotos) {
      return;
    }

    const button = createElement("button", "panel-close panel-icon-action result-panel-icon-action mobile-parcel-save-button");
    button.replaceChildren(uiIcons.create("save"));
    button.id = "mobile-parcel-save-button";
    button.type = "button";
    button.title = TEXT.saveParcel;
    button.setAttribute("aria-label", TEXT.saveParcel);
    button.disabled =
      state.saveState === "saving" ||
      !(pendingPhotos && state.savedParcelId) && !window.MapParcelState.canSaveAnalyzedParcel(parcel);
    button.setAttribute("aria-controls", "parcel-save-sheet");
    button.setAttribute("aria-busy", state.saveState === "saving" ? "true" : "false");
    button.addEventListener("click", () => {
      if (!(pendingPhotos && state.savedParcelId) && !window.MapParcelState.canSaveAnalyzedParcel(parcel)) {
        return;
      }
      openSaveSheet(parcel, async (onProgress) => {
        if (typeof options.onSave === "function") {
          return options.onSave(onProgress);
        }
      });
    });

    header.insertBefore(button, header.querySelector(".result-panel-close"));
  }

  function createParcelSummary(parcel) {
    const summary = [];
    if (parcel.cropType) {
      summary.push(formatters.getCropTypeLabel(parcel.cropType));
    }
    if (parcel.riceVariety) {
      summary.push(parcel.riceVariety);
    }
    if (parcel.areaRai !== null && parcel.areaRai !== undefined) {
      summary.push(formatters.formatAreaRaiCompact(parcel.areaRai));
    }
    return summary.join(" · ");
  }

  function getParcelDisplayName(parcel) {
    return parcel.parcelName || parcel.parcelCode || "แปลง";
  }

  function createSavedParcelHeader(parcel, isExpanded, actionsId, onToggle) {
    const header = createElement("button", "saved-parcel-header saved-parcel-toggle");
    header.type = "button";
    header.setAttribute("aria-expanded", isExpanded ? "true" : "false");
    header.setAttribute("aria-controls", actionsId);
    header.addEventListener("click", onToggle);

    const titleWrap = createElement("span", "saved-parcel-title");
    const title = createElement("span", "saved-parcel-name", getParcelDisplayName(parcel));
    const summary = createElement("span", "saved-parcel-summary", createParcelSummary(parcel));
    const dateValue = parcel.plantingDate
      ? `ปลูก ${formatters.formatThaiDateOnly(parcel.plantingDate)}`
      : formatters.formatThaiDateTime(parcel.updatedAt || parcel.createdAt);
    const date = createElement("span", "saved-parcel-date", dateValue);
    const chevron = createElement("span", "saved-parcel-chevron");
    uiIcons.setChevron(chevron, isExpanded);

    titleWrap.append(title);
    if (summary.textContent) {
      titleWrap.appendChild(summary);
    }
    if (date.textContent) {
      titleWrap.appendChild(date);
    }
    header.append(titleWrap, chevron);
    return header;
  }

  function renderParcelCards(container) {
    const search = myParcelsSearchTerm.trim().toLocaleLowerCase();
    const matches = search
      ? cachedParcels.filter((parcel) => [
        parcel.parcelName,
        parcel.parcelCode,
        parcel.cropType,
        formatters.getCropTypeLabel(parcel.cropType),
        parcel.riceVariety,
      ].some((value) => String(value || "").toLocaleLowerCase().includes(search)))
      : cachedParcels;
    const focus = matches.find((parcel) => parcel.id === focusedSavedParcelId);
    const parcels = focus ? [focus, ...matches.filter((parcel) => parcel.id !== focus.id)] : matches;
    container.replaceChildren();
    if (!parcels.length) {
      container.appendChild(createElement("p", "parcel-empty", search ? TEXT.noResults : TEXT.empty));
      return;
    }

    if (expandedSavedParcelId && !cachedParcels.some((parcel) => parcel.id === expandedSavedParcelId)) {
      expandedSavedParcelId = null;
    }

    parcels.forEach((parcel) => {
      const isFocused = parcel.id === focusedSavedParcelId;
      const isExpanded = parcel.id === expandedSavedParcelId;
      const card = createElement(
        "article",
        `saved-parcel-card${isExpanded ? " is-expanded" : ""}${isFocused ? " is-focused" : ""}`,
      );
      card.dataset.parcelId = parcel.id;
      const actionsId = `saved-parcel-actions-${parcel.id}`;
      const header = createSavedParcelHeader(parcel, isExpanded, actionsId, () => {
        focusedSavedParcelId = null;
        expandedSavedParcelId = isExpanded ? null : parcel.id;
        renderParcelCards(container);
      });
      const actions = createElement("div", "saved-parcel-actions");
      actions.id = actionsId;
      actions.hidden = !isExpanded;
      const makeButton = (label, onClick, className = "parcel-action") => {
        const button = createElement("button", className, label);
        uiIcons.setActionLabel(button, label);
        button.type = "button";
        button.addEventListener("click", (event) => {
          event.stopPropagation();
          onClick();
        });
        return button;
      };

      const primaryActions = createElement("div", "saved-parcel-action-group");
      primaryActions.append(
        makeButton("ดูแปลง", () => handlers.onOpenParcel?.(parcel), "parcel-action primary"),
        makeButton("รายละเอียด", () => handlers.onAnalyzeParcel?.(parcel, { reuseCachedResult: true })),
      );
      const editActions = createElement("div", "saved-parcel-action-group");
      const disableWhenOffline = (button) => {
        if (myParcelsOffline) {
          button.disabled = true;
          button.setAttribute("aria-disabled", "true");
        }
        return button;
      };
      editActions.append(
        disableWhenOffline(makeButton("แก้ไขข้อมูล", () => {
          openEditSheet(parcel, async (updatedParcel) => {
            cachedParcels = cachedParcels.map((item) =>
              item.id === updatedParcel.id ? updatedParcel : item,
            );
            renderParcelCards(container);
            handlers.onParcelUpdated?.(updatedParcel);
            notifyParcelsChanged("changed");
          });
        })),
        disableWhenOffline(makeButton(TEXT.editBoundary, () => handlers.onEditBoundary?.(parcel))),
      );
      const secondaryActions = createElement("div", "saved-parcel-action-group saved-parcel-secondary-actions");
      secondaryActions.append(
        disableWhenOffline(makeButton("วิเคราะห์ใหม่", () => handlers.onAnalyzeParcel?.(parcel))),
        disableWhenOffline(makeButton("ลบ", () => openDeleteDialog(parcel, container), "parcel-action danger-quiet")),
      );
      actions.append(primaryActions, editActions, secondaryActions);

      card.append(header, actions);
      container.appendChild(card);
    });
  }

  // Lets other parts of a page follow the parcel list without owning it.
  function notifyParcelsChanged(status) {
    if (typeof window.dispatchEvent !== "function" || typeof window.CustomEvent !== "function") return;
    window.dispatchEvent(new window.CustomEvent("map-parcels-changed", { detail: { status } }));
  }

  function applyLoadedParcels(result, requestRevision) {
    if (!window.MapParcelState.shouldAcceptListResponse(requestRevision, listRevision)) {
      return { stale: true };
    }

    cachedParcels = Array.isArray(result?.parcels) ? result.parcels : [];
    syncMyParcelsButton();
    let layerResult = null;
    try {
      layerResult = handlers.onParcelsLoaded?.(cachedParcels) || null;
    } catch (error) {
      layerResult = { skipped: cachedParcels.length };
    }
    notifyParcelsChanged("loaded");
    return { stale: false, parcels: cachedParcels, layerResult };
  }

  function requestMyParcels() {
    if (activeListRequest) {
      return activeListRequest;
    }

    const requestRevision = ++listRevision;
    activeListRequest = window.MapApi.listMyParcels()
      .then((result) => applyLoadedParcels(result, requestRevision), (error) => {
        notifyParcelsChanged("failed");
        throw error;
      })
      .finally(() => {
        activeListRequest = null;
      });
    return activeListRequest;
  }

  async function refreshSavedParcelsState() {
    if (!isLiffEnabled() || !liffReady) {
      syncMyParcelsButton();
      return null;
    }

    try {
      return await requestMyParcels();
    } catch (error) {
      syncMyParcelsButton();
      return null;
    }
  }

  function setRefreshLoading(button, icon, loading) {
    if (!button || !icon) return;
    button.disabled = loading;
    if (loading) {
      button.setAttribute("aria-busy", "true");
      icon.classList.add("ui-icon-spin");
    } else {
      button.removeAttribute("aria-busy");
      icon.classList.remove("ui-icon-spin");
    }
  }

  async function loadMyParcels(container, status, refreshButton, refreshIcon) {
    setRefreshLoading(refreshButton, refreshIcon, true);
    setStatus(status, TEXT.loading);
    if (cachedParcels.length) renderParcelCards(container);
    else container.replaceChildren();

    try {
      const result = await requestMyParcels();
      if (!result || result.stale) {
        return;
      }
      myParcelsOffline = false;
      setStatus(
        status,
        result.layerResult && result.layerResult.skipped > 0 ? TEXT.partialMapLoad : "",
        result.layerResult && result.layerResult.skipped > 0 ? "error" : undefined,
      );
      renderParcelCards(container);
    } catch (error) {
      if (isTransportError(error)) {
        myParcelsOffline = window.navigator?.onLine === false;
        if (cachedParcels.length) {
          renderParcelCards(container);
          setStatus(status, myParcelsOffline
            ? "⚠ ออฟไลน์ · แสดงรายการล่าสุดที่โหลดไว้"
            : "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ · แสดงรายการล่าสุดที่โหลดไว้", "warning");
          status.appendChild(createElement("span", "my-parcels-status-detail",
            "แก้ไขหรือลบได้เมื่อกลับมาออนไลน์"));
        } else {
          container.replaceChildren();
          setStatus(status, myParcelsOffline
            ? "ออฟไลน์อยู่ ยังโหลดรายการแปลงไม่ได้ ระบบจะโหลดให้เมื่อกลับมาออนไลน์"
            : "เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณากด ⟳ เพื่อลองใหม่", "warning");
        }
      } else {
        myParcelsOffline = false;
        if (cachedParcels.length) renderParcelCards(container);
        else container.replaceChildren();
        const message = [401, 404].includes(error?.statusCode)
          ? getFriendlyError(error)
          : "โหลดรายการแปลงไม่สำเร็จ กรุณากด ⟳ เพื่อลองใหม่";
        setStatus(status, message, "error");
      }
    } finally {
      setRefreshLoading(refreshButton, refreshIcon, false);
    }
  }

  function openMyParcelsSheet(options = {}) {
    if (!liffReady) {
      showLineOnlyMessage();
      return;
    }
    if (window.MapUi && typeof window.MapUi.closeTemporaryParcelPanel === "function") {
      window.MapUi.closeTemporaryParcelPanel();
    }
    document.getElementById("my-parcels-sheet")?._onClose?.();
    const { backdrop, body, closeButton } = createSheet("my-parcels-sheet", TEXT.myParcels);
    const header = closeButton.parentElement;
    const headerActions = createElement("div", "my-parcels-header-actions");
    const refreshButton = createElement("button", "panel-close panel-icon-action my-parcels-refresh");
    const refreshIcon = uiIcons.create("rotate-right");
    refreshButton.replaceChildren(refreshIcon);
    refreshButton.type = "button";
    refreshButton.setAttribute("aria-label", "โหลดรายการใหม่");
    refreshButton.title = "โหลดรายการใหม่";
    headerActions.append(refreshButton, closeButton);
    header.appendChild(headerActions);
    if (options.focusParcelId) {
      focusedSavedParcelId = options.focusParcelId;
      expandedSavedParcelId = options.focusParcelId;
      myParcelsSearchTerm = "";
    } else {
      focusedSavedParcelId = null;
    }
    const searchRow = createElement("div", "my-parcels-search-row");
    const searchInput = createElement("input", "my-parcels-search");
    searchInput.id = "my-parcels-search";
    searchInput.type = "search";
    searchInput.placeholder = "ค้นหาแปลง";
    searchInput.setAttribute("aria-label", "ค้นหาแปลงตามชื่อ รหัส ชนิดพืช หรือพันธุ์");
    searchInput.value = myParcelsSearchTerm;
    const clearButton = createElement("button", "my-parcels-search-clear");
    clearButton.type = "button";
    clearButton.title = "ล้างคำค้น";
    clearButton.setAttribute("aria-label", "ล้างคำค้น");
    clearButton.replaceChildren(uiIcons.create("close"));
    clearButton.hidden = !myParcelsSearchTerm;
    searchRow.append(searchInput, clearButton);
    const status = createElement("p", "parcel-sheet-status");
    status.id = "my-parcels-status";
    status.setAttribute("aria-live", "polite");
    status.setAttribute("role", "status");
    const list = createElement("div", "my-parcels-list");
    list.id = "my-parcels-list";
    searchInput.addEventListener("input", () => {
      myParcelsSearchTerm = searchInput.value;
      focusedSavedParcelId = null;
      clearButton.hidden = !myParcelsSearchTerm;
      renderParcelCards(list);
      list.scrollTop = 0;
    });
    clearButton.addEventListener("click", () => {
      searchInput.value = "";
      myParcelsSearchTerm = "";
      focusedSavedParcelId = null;
      clearButton.hidden = true;
      renderParcelCards(list);
      list.scrollTop = 0;
      searchInput.focus({ preventScroll: true });
    });
    if (options.notice) {
      const notice = createElement("p", "parcel-sheet-status is-warning", options.notice);
      notice.setAttribute("role", "status");
      body.appendChild(notice);
    }
    body.append(status, searchRow, list);
    let loadPromise = null;
    const load = () => {
      if (loadPromise) return loadPromise;
      loadPromise = loadMyParcels(list, status, refreshButton, refreshIcon)
        .finally(() => { loadPromise = null; });
      return loadPromise;
    };
    const onOnline = () => {
      if (document.getElementById("my-parcels-sheet") === backdrop) void load();
    };
    backdrop._onClose = () => window.removeEventListener("online", onOnline);
    backdrop._reloadMyParcels = load;
    refreshButton.addEventListener("click", () => { void load(); });
    window.addEventListener("online", onOnline);
    void load();
  }

  function openDeleteDialog(parcel, listContainer) {
    const { backdrop, body } = createSheet("parcel-delete-dialog", TEXT.deleteTitle);
    let isDeleting = false;
    const message = createElement(
      "p",
      "result-message",
      `ต้องการลบแปลง “${parcel.parcelName || parcel.parcelCode || "แปลง"}” หรือไม่`,
    );
    const note = createElement("p", "parcel-note", TEXT.deleteNote);
    const status = createElement("p", "parcel-sheet-status");
    status.hidden = true;
    status.setAttribute("aria-live", "polite");
    const actions = createElement("div", "parcel-sheet-actions");
    const cancelButton = createElement("button", "panel-button secondary", TEXT.cancel);
    uiIcons.setActionLabel(cancelButton, TEXT.cancel);
    cancelButton.type = "button";
    cancelButton.addEventListener("click", () => closeSheet(backdrop));
    const deleteButton = createElement("button", "panel-button danger", TEXT.delete);
    uiIcons.setActionLabel(deleteButton, TEXT.delete);
    deleteButton.type = "button";
    deleteButton.addEventListener("click", async () => {
      if (isDeleting) {
        return;
      }
      isDeleting = true;
      cancelButton.disabled = true;
      deleteButton.disabled = true;
      setStatus(status, TEXT.deleting);
      try {
        await window.MapApi.deleteMyParcel(parcel.id);
      } catch (error) {
        isDeleting = false;
        cancelButton.disabled = false;
        deleteButton.disabled = false;
        setStatus(status, getFriendlyError(error), "error");
        return;
      }
      closeSheet(backdrop);
      listRevision += 1;
      cachedParcels = cachedParcels.filter((item) => item.id !== parcel.id);
      syncMyParcelsButton();
      if (expandedSavedParcelId === parcel.id) {
        expandedSavedParcelId = null;
      }
      if (focusedSavedParcelId === parcel.id) {
        focusedSavedParcelId = null;
      }
      if (listContainer) {
        renderParcelCards(listContainer);
      }
      handlers.onParcelDeleted?.(parcel.id);
      notifyParcelsChanged("changed");
      setStatus(document.getElementById("my-parcels-status"), TEXT.deleted, "success");
    });
    actions.append(cancelButton, deleteButton);
    body.append(message, note, status, actions);
  }

  function refreshMyParcelsIfOpen() {
    const sheet = document.getElementById("my-parcels-sheet");
    if (!sheet) {
      return false;
    }
    const list = document.getElementById("my-parcels-list");
    const status = document.getElementById("my-parcels-status");
    if (list && status) {
      const load = sheet._reloadMyParcels;
      if (typeof load === "function") void load();
      else void loadMyParcels(list, status);
      return true;
    }
    return false;
  }

  function confirmOpenSavedParcel() {
    return new Promise((resolve) => {
      const { backdrop, body } = createSheet("parcel-open-confirm-dialog", TEXT.myParcels);
      body.appendChild(createElement("p", "result-message", TEXT.openUnsavedConfirm));
      const actions = createElement("div", "parcel-sheet-actions");
      const cancelButton = createElement("button", "panel-button secondary", TEXT.cancel);
      uiIcons.setActionLabel(cancelButton, TEXT.cancel);
      cancelButton.type = "button";
      cancelButton.addEventListener("click", () => {
        closeSheet(backdrop);
        resolve(false);
      });
      const openButton = createElement("button", "panel-button", "เปิดแปลง");
      uiIcons.setActionLabel(openButton, "เปิดแปลง");
      openButton.type = "button";
      openButton.addEventListener("click", () => {
        closeSheet(backdrop);
        resolve(true);
      });
      actions.append(cancelButton, openButton);
      body.appendChild(actions);
    });
  }

  function closeMyParcelsSheet() {
    const sheet = document.getElementById("my-parcels-sheet");
    if (sheet) {
      closeSheet(sheet);
    }
  }

  function replaceCachedParcel(parcel) {
    if (!parcel || !parcel.id) {
      return;
    }
    cachedParcels = cachedParcels.map((item) => (item.id === parcel.id ? parcel : item));
    syncMyParcelsButton();
    const list = document.getElementById("my-parcels-list");
    if (list) {
      renderParcelCards(list);
    }
    notifyParcelsChanged("changed");
  }

  function upsertCachedParcel(parcel) {
    if (!parcel || !parcel.id) {
      return;
    }
    const existingIndex = cachedParcels.findIndex((item) => item.id === parcel.id);
    if (existingIndex >= 0) {
      cachedParcels = cachedParcels.map((item) => (item.id === parcel.id ? parcel : item));
    } else {
      cachedParcels = [parcel, ...cachedParcels];
    }
    syncMyParcelsButton();
    const list = document.getElementById("my-parcels-list");
    if (list) {
      renderParcelCards(list);
    }
    notifyParcelsChanged("changed");
  }

  function init(options = {}) {
    handlers = options;
    syncMyParcelsButton();
  }

  const api = {
    init,
    setLiffReady(value) {
      liffReady = Boolean(value);
      syncMyParcelsButton();
      if (liffReady) {
        refreshSavedParcelsState();
      } else {
        notifyParcelsChanged("signed-out");
      }
    },
    getParcels: () => cachedParcels.slice(),
    renderSaveAction,
    openSaveSheet,
    openEditSheet,
    openMyParcelsSheet,
    closeMyParcelsSheet,
    replaceCachedParcel,
    upsertCachedParcel,
    refreshSavedParcelsState,
    refreshMyParcelsIfOpen,
    confirmOpenSavedParcel,
    getFriendlyError,
    text: TEXT,
  };

  window.MapParcelManagement = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(window, document);
