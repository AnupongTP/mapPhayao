(function (window) {
  const formatters = window.MapFormatters;
  const uiIcons = window.MapUiIcons || {
    create() {
      const icon = document.createElement("span");
      icon.setAttribute?.("aria-hidden", "true");
      return icon;
    },
    setLabel(element, iconName, text) {
      element.textContent = text;
      return element;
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
    empty: formatters.EMPTY_TEXT,
    notEvaluated: formatters.NOT_EVALUATED_TEXT,
    locationTitle: "ตำแหน่งที่เลือก",
    instruction: "คลิกบนแผนที่ ลากหมุด หรือใช้ตำแหน่งปัจจุบัน",
    noSelection: "ยังไม่ได้เลือกตำแหน่ง",
    mapReady: "เลือกตำแหน่งแล้ว กรุณาตรวจสอบหมุดและกดยืนยันตำแหน่ง",
    dragReady: "อัปเดตตำแหน่งแล้ว กรุณาตรวจสอบหมุดและกดยืนยันตำแหน่ง",
    locate: "ตำแหน่งของฉัน",
    confirm: "ยืนยันตำแหน่ง",
    lineSummary: "รับสรุปข้อมูลทาง LINE",
    lineSummarySendingShort: "กำลังส่ง...",
    lineSummarySentShort: "ส่งข้อมูลแล้ว",
    gpsLoading: "กำลังค้นหาตำแหน่งปัจจุบัน...",
    gpsReady: "พบตำแหน่งปัจจุบันแล้ว กรุณาตรวจสอบหมุดและกดยืนยันตำแหน่ง",
    apiLoading: "กำลังตรวจสอบข้อมูลพื้นที่...",
    unsupported:
      "อุปกรณ์หรือเบราว์เซอร์นี้ไม่รองรับการระบุตำแหน่ง กรุณาเลือกตำแหน่งจากแผนที่",
    permissionDenied:
      "ไม่สามารถเข้าถึงตำแหน่งได้ กรุณาอนุญาตการใช้ตำแหน่ง หรือเลือกตำแหน่งจากแผนที่",
    positionUnavailable: "ไม่พบตำแหน่งปัจจุบัน กรุณาลองใหม่หรือเลือกตำแหน่งจากแผนที่",
    timeout: "ใช้เวลาค้นหาตำแหน่งนานเกินไป กรุณาลองใหม่",
    secureContext:
      "เบราว์เซอร์ไม่อนุญาตให้เข้าถึงตำแหน่ง กรุณาใช้งานผ่าน HTTPS หรือ localhost",
    apiError: "ไม่สามารถโหลดข้อมูลพื้นที่ได้ กรุณาลองใหม่",
    noGisData: "ไม่พบข้อมูล GIS สำหรับตำแหน่งนี้",
    phayaoCoverage: "ข้อมูลปัจจุบันครอบคลุมเฉพาะพื้นที่จังหวัดพะเยา",
    pointResultTitle: "ผลการตรวจสอบตำแหน่ง",
    parcelResultTitle: "ผลการตรวจสอบพื้นที่แปลง",
    mapSource: "เลือกจากแผนที่",
    dragSource: "ลากหมุด",
    gpsSource: "ตำแหน่งปัจจุบัน",
    detailLinkSource: "ลิงก์รายละเอียด",
    riceSuitabilityTitle: "ความเหมาะสมของที่ดินสำหรับปลูกข้าว",
    maizeSuitabilityTitle: "ความเหมาะสมของที่ดินสำหรับปลูกข้าวโพด",
    riceSuitabilitySource:
      "ผลจากชั้นข้อมูลความเหมาะสมของที่ดินของกรมพัฒนาที่ดิน",
    temporaryParcelTitle: "พื้นที่แปลงชั่วคราว",
    drawParcel: "วาดพื้นที่แปลง",
    saveEdit: "บันทึกแก้ไข",
    saveBoundary: "บันทึกขอบเขต",
    cancelEdit: "ยกเลิกแก้ไข",
    cancel: "ยกเลิก",
    parcelLoading: "กำลังวิเคราะห์พื้นที่แปลง...",
    parcelAnalyzeError: "ไม่สามารถวิเคราะห์พื้นที่แปลงได้ กรุณาลองใหม่",
    parcelNameRequired: "ชื่อพื้นที่แปลงต้องไม่เป็นค่าว่าง",
    parcelNameField: "ชื่อพื้นที่แปลง",
    parcelNoRiceCoverage:
      "ไม่พบข้อมูลความเหมาะสมของที่ดินสำหรับปลูกข้าวในพื้นที่แปลงนี้",
    parcelNoMaizeCoverage:
      "ไม่พบข้อมูลความเหมาะสมของที่ดินสำหรับปลูกข้าวโพดในพื้นที่แปลงนี้",
    pointNoMaizeCoverage:
      "ไม่พบข้อมูลความเหมาะสมของที่ดินสำหรับปลูกข้าวโพด ณ จุดนี้",
    pointNoRiceCoverage:
      "ไม่พบข้อมูลความเหมาะสมของที่ดินสำหรับปลูกข้าว ณ จุดนี้",
    parcelEditLocked:
      "กำลังวาดหรือแก้ไขพื้นที่แปลง กรุณาดำเนินการให้เสร็จก่อน",
    parcelSummaryTitle: "สรุปผลจากชั้นข้อมูลความเหมาะสมของที่ดิน",
    parcelSummaryNote:
      "ผลนี้ได้จากการซ้อนทับพื้นที่แปลงกับชั้นข้อมูลความเหมาะสมของที่ดินของกรมพัฒนาที่ดิน โดยแสดงผลของข้าวและข้าวโพดแยกกัน และยังไม่ใช่คำแนะนำว่าควรเลือกปลูกพืชชนิดใด",
  };

  const suitabilityLabels = {
    S1: "เหมาะสมมาก",
    S2: "เหมาะสมปานกลาง",
    S3: "เหมาะสมน้อย",
    N: "ไม่เหมาะสม",
  };

  const suitabilityClasses = {
    S1: "status-s1",
    S2: "status-s2",
    S3: "status-s3",
    N: "status-n",
    NO_COVERAGE: "status-no-coverage",
  };

  const parcelControlState = {
    drawButton: null,
    saveButton: null,
    cancelButton: null,
    savedParcelButton: null,
    temporaryParcelButton: null,
    hasSavedParcels: false,
    hasTemporaryParcels: false,
    hideParcelButtons: false,
    parcelPanel: null,
    parcelList: null,
    desktopDrawTools: null,
    mobileDrawHud: null,
    mobileDrawHint: null,
    mobileDrawUndoButton: null,
    mobileDrawAddButton: null,
    mobileDrawFinishButton: null,
    mobileDrawCancelButton: null,
    mobileDrawHelp: null,
    mobileDrawCoordinateButton: null,
    mobileDrawReticle: null,
    mobileDrawDistance: null,
    menuToggle: null,
    closeMenu: null,
    controlContainer: null,
  };
  const mobileLayerDrawerState = {
    control: null,
    container: null,
    toggle: null,
    scrim: null,
    open: false,
  };
  const mobileLayoutMediaQuery = window.matchMedia
    ? window.matchMedia("(max-width: 700px)")
    : null;
  let mobileLocationLauncherAction = null;
  let expandedTemporaryParcelId = null;
  let resultPanelCloseHandler = null;
  let locationActionsEnabled = true;
  let savedParcelPanelActions = {};
  let savedParcelPanelParcel = null;
  let lineSummaryClickHandler = null;
  let latestLineSummaryButtonState = {
    visible: false,
    enabled: false,
    text: TEXT.lineSummary,
    busy: false,
  };

  function syncSidebarLayoutState() {
    const sidebar = ensureSidebar();
    const resultPanel = document.getElementById("result-panel");
    const hasResultPanel = Boolean(resultPanel && resultPanel.classList.contains("is-open"));
    sidebar.classList.toggle("has-result-panel", hasResultPanel);
  }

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

  function setCloseIcon(button, label) {
    button.replaceChildren(uiIcons.create("close"));
    button.setAttribute("aria-label", label);
    button.title = label;
  }

  function isMobileLayout() {
    return mobileLayoutMediaQuery ? mobileLayoutMediaQuery.matches : window.innerWidth <= 700;
  }

  function setBodyClass(className, enabled) {
    if (document.body && document.body.classList) {
      document.body.classList.toggle(className, Boolean(enabled));
    }
  }

  function syncMobileLayerDrawerBottom() {
    const state = mobileLayerDrawerState;
    if (!state.container || !state.scrim) {
      return;
    }

    const actionBar = document.getElementById("mobile-point-actions");
    const viewportHeight = Number(window.innerHeight);
    let reservedBottom = 96;
    if (
      actionBar
      && !actionBar.hidden
      && typeof actionBar.getBoundingClientRect === "function"
      && Number.isFinite(viewportHeight)
    ) {
      const actionBarRect = actionBar.getBoundingClientRect();
      if (Number.isFinite(actionBarRect.top) && actionBarRect.top >= 0) {
        reservedBottom = Math.max(reservedBottom, viewportHeight - actionBarRect.top + 12);
      }
    }

    const bottomValue = `${Math.ceil(reservedBottom)}px`;
    state.container.style?.setProperty?.("--mobile-layer-drawer-bottom", bottomValue);
    state.scrim.style?.setProperty?.("--mobile-layer-drawer-bottom", bottomValue);
  }

  function closeMobileLayerDrawer() {
    const state = mobileLayerDrawerState;
    state.open = false;
    if (state.control && typeof state.control.collapse === "function") {
      state.control.collapse();
    }
    if (state.container && state.container.classList) {
      state.container.classList.remove("is-mobile-drawer-open");
    }
    if (state.toggle) {
      state.toggle.setAttribute("aria-expanded", "false");
    }
    if (state.scrim) {
      state.scrim.hidden = true;
    }
    setBodyClass("mobile-layer-drawer-open", false);
  }

  function openMobileLayerDrawer() {
    const state = mobileLayerDrawerState;
    if (!isMobileLayout() || !state.container) {
      return;
    }
    closeTemporaryParcelPanel();
    syncMobileLayerDrawerBottom();
    state.open = true;
    if (state.control && typeof state.control.expand === "function") {
      state.control.expand();
    }
    if (state.container.classList) {
      state.container.classList.add("is-mobile-drawer-open");
    }
    if (state.toggle) {
      state.toggle.setAttribute("aria-expanded", "true");
    }
    if (state.scrim) {
      state.scrim.hidden = false;
    }
    setBodyClass("mobile-layer-drawer-open", true);
  }

  function isMobileLayerDrawerOpen() {
    return Boolean(mobileLayerDrawerState.open);
  }

  function enhanceMobileLayerControl(control) {
    if (!control || typeof control.getContainer !== "function") {
      return control;
    }

    const container = control.getContainer();
    if (!container || typeof container.querySelector !== "function") {
      return control;
    }

    const toggle = container.querySelector(".leaflet-control-layers-toggle");
    const list = container.querySelector(".leaflet-control-layers-list");
    if (!toggle || !list) {
      return control;
    }

    if (typeof toggle.replaceChildren === "function") {
      toggle.replaceChildren(uiIcons.create("layers"));
      toggle.classList?.add("map-layer-control-toggle");
    }

    const header = createElement("div", "mobile-layer-drawer-header");
    header.appendChild(createElement("h2", null, "ชั้นข้อมูลแผนที่"));
    const closeButton = createElement("button", "mobile-layer-drawer-close panel-icon-action panel-close-icon");
    closeButton.type = "button";
    setCloseIcon(closeButton, "ปิดรายการชั้นข้อมูลแผนที่");
    header.appendChild(closeButton);
    list.prepend(header);

    const scrim = createElement("div", "mobile-layer-drawer-scrim");
    scrim.hidden = true;
    document.body.appendChild(scrim);

    mobileLayerDrawerState.control = control;
    mobileLayerDrawerState.container = container;
    mobileLayerDrawerState.toggle = toggle;
    mobileLayerDrawerState.scrim = scrim;

    toggle.setAttribute("aria-label", "เปิดรายการชั้นข้อมูลแผนที่");
    toggle.setAttribute("aria-expanded", "false");
    toggle.addEventListener(
      "click",
      (event) => {
        if (!isMobileLayout()) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        if (mobileLayerDrawerState.open) {
          closeMobileLayerDrawer();
        } else {
          openMobileLayerDrawer();
        }
      },
      true,
    );
    const handleCloseButton = (event) => {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      closeMobileLayerDrawer();
    };
    closeButton.addEventListener("click", handleCloseButton, true);
    scrim.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      closeMobileLayerDrawer();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && mobileLayerDrawerState.open) {
        event.preventDefault();
        closeMobileLayerDrawer();
      }
    });

    const handleLayoutChange = () => {
      if (!isMobileLayout()) {
        closeMobileLayerDrawer();
      } else if (mobileLayerDrawerState.open) {
        syncMobileLayerDrawerBottom();
      }
      syncMobilePanelState();
    };
    if (mobileLayoutMediaQuery?.addEventListener) {
      mobileLayoutMediaQuery.addEventListener("change", handleLayoutChange);
    } else if (mobileLayoutMediaQuery?.addListener) {
      mobileLayoutMediaQuery.addListener(handleLayoutChange);
    }
    if (typeof window.addEventListener === "function") {
      window.addEventListener("resize", () => {
        if (mobileLayerDrawerState.open) {
          syncMobileLayerDrawerBottom();
        }
      });
    }

    return control;
  }

  function ensureMobileLocationLauncher() {
    let launcher = document.getElementById("mobile-location-launcher");
    if (launcher) {
      return launcher;
    }

    launcher = createElement("button", "mobile-location-launcher");
    launcher.id = "mobile-location-launcher";
    launcher.type = "button";
    launcher.setAttribute("aria-controls", "location-panel");
    launcher.setAttribute("aria-label", TEXT.locate);
    launcher.title = TEXT.locate;
    const launcherIcon = createElement("span", "mobile-location-launcher-icon");
    launcherIcon.appendChild(uiIcons.create("locate"));
    launcher.append(launcherIcon, createElement("span", "mobile-location-launcher-text", TEXT.locate));
    launcher.addEventListener("click", () => {
      if (typeof mobileLocationLauncherAction === "function") {
        mobileLocationLauncherAction();
      } else {
        openMobileLocationPanel();
      }
    });
    document.body.appendChild(launcher);
    return launcher;
  }

  function setMobileLocationLauncherLoading(isLoading) {
    const launcher = ensureMobileLocationLauncher();
    const text = launcher.querySelector(".mobile-location-launcher-text");
    launcher.disabled = Boolean(isLoading) || !locationActionsEnabled;
    launcher.setAttribute("aria-busy", isLoading ? "true" : "false");
    if (text) {
      text.textContent = isLoading ? "กำลังค้นหา..." : TEXT.locate;
    }
  }

  function ensureMobilePointConfirmButton() {
    const actionBar = ensureMobilePointActionBar();
    let button = document.getElementById("mobile-point-confirm");
    if (button) {
      if (button.parentElement !== actionBar) {
        actionBar.appendChild(button);
      }
      return button;
    }

    button = createElement("button", "mobile-point-confirm", "ยืนยันตำแหน่ง");
    uiIcons.setActionLabel(button, "ยืนยันตำแหน่ง");
    button.id = "mobile-point-confirm";
    button.type = "button";
    button.hidden = true;
    button.setAttribute("aria-controls", "result-panel");
    button.setAttribute("aria-label", "ยืนยันตำแหน่งที่เลือก");
    button.setAttribute("aria-busy", "false");
    actionBar.appendChild(button);
    return button;
  }

  function ensureMobilePointActionBar() {
    let actionBar = document.getElementById("mobile-point-actions");
    if (actionBar) {
      return actionBar;
    }

    actionBar = createElement("div", "mobile-point-actions");
    actionBar.id = "mobile-point-actions";
    actionBar.hidden = true;
    document.body.appendChild(actionBar);
    return actionBar;
  }

  function bindLineSummaryButton(button) {
    if (!button) {
      return;
    }
    button.onclick =
      typeof lineSummaryClickHandler === "function" ? lineSummaryClickHandler : null;
  }

  function ensureMobileLineSummaryButton() {
    const actionBar = ensureMobilePointActionBar();
    let button = document.getElementById("mobile-line-summary-button");
    if (button) {
      if (button.parentElement !== actionBar) {
        actionBar.appendChild(button);
      }
      bindLineSummaryButton(button);
      return button;
    }

    button = createElement(
      "button",
      "mobile-point-confirm mobile-line-summary-button",
      TEXT.lineSummary,
    );
    uiIcons.setActionLabel(button, TEXT.lineSummary);
    button.id = "mobile-line-summary-button";
    button.type = "button";
    button.hidden = true;
    button.disabled = true;
    button.dataset.lineSummaryButton = "true";
    button.setAttribute("aria-controls", "mobile-line-summary-status");
    button.setAttribute("aria-label", TEXT.lineSummary);
    button.setAttribute("aria-busy", "false");
    bindLineSummaryButton(button);
    actionBar.appendChild(button);
    return button;
  }

  function ensureMobileLineSummaryStatus() {
    const actionBar = ensureMobilePointActionBar();
    let status = document.getElementById("mobile-line-summary-status");
    if (status) {
      if (status.parentElement !== actionBar) {
        actionBar.appendChild(status);
      }
      return status;
    }

    status = createElement("p", "mobile-line-summary-status");
    status.id = "mobile-line-summary-status";
    status.hidden = true;
    status.setAttribute("aria-live", "polite");
    status.setAttribute("role", "status");
    actionBar.appendChild(status);
    return status;
  }

  function syncMobilePointActionBarVisibility() {
    const actionBar = ensureMobilePointActionBar();
    const confirmButton = document.getElementById("mobile-point-confirm");
    const summaryButton = document.getElementById("mobile-line-summary-button");
    const summaryStatus = document.getElementById("mobile-line-summary-status");
    const hasVisibleContent =
      isMobileLayout() &&
      ((confirmButton && !confirmButton.hidden) ||
        (summaryButton && !summaryButton.hidden) ||
        (summaryStatus && !summaryStatus.hidden));

    actionBar.hidden = !hasVisibleContent;
    if (mobileLayerDrawerState.open) {
      syncMobileLayerDrawerBottom();
    }
  }

  function syncMobilePanelState() {
    const panel = document.getElementById("location-panel");
    const resultPanel = document.getElementById("result-panel");
    const launcher = document.getElementById("mobile-location-launcher");
    const isMobile = isMobileLayout();
    const isLocationOpen = Boolean(panel && panel.classList.contains("is-mobile-open"));
    const isResultOpen = Boolean(resultPanel && resultPanel.classList.contains("is-open"));

    if (panel) {
      panel.querySelector("#location-panel-content").hidden = false;
      if (!isMobile) {
        panel.classList.remove("is-mobile-open");
      } else if (isResultOpen) {
        panel.classList.remove("is-mobile-open");
      }
    }

    if (launcher) {
      const actions = panel?.querySelector(".location-actions");
      const isDesktopLocationOpen = !isMobile && panel?.classList.contains("is-open");
      const parent = (isMobile ? !isLocationOpen : !isDesktopLocationOpen) ? document.body : actions;
      if (parent && launcher.parentElement !== parent) {
        parent.prepend(launcher);
      }
      launcher.hidden = isMobile && isResultOpen;
      launcher.setAttribute("aria-expanded", isLocationOpen ? "true" : "false");
    }

    syncSidebarLayoutState();
  }

  function openMobileLocationPanel() {
    closeMobileLayerDrawer();
    ensureLocationPanel();
    const panel = document.getElementById("location-panel");
    const resultPanel = document.getElementById("result-panel");
    if (!isMobileLayout() || !panel) {
      panel?.classList.add("is-open");
      syncMobilePanelState();
      return;
    }

    if (resultPanel) {
      resultPanel.classList.remove("is-open");
    }
    panel.classList.add("is-mobile-open");
    syncMobilePanelState();
  }

  function closeMobileLocationPanel() {
    const panel = document.getElementById("location-panel");
    if (panel) {
      panel.classList.remove("is-mobile-open");
      panel.classList.remove("is-open");
    }
    syncMobilePanelState();
  }

  function openDesktopLocationPanel() {
    if (isMobileLayout()) return;
    ensureLocationPanel().classList.add("is-open");
    syncMobilePanelState();
  }

  function openResultPanel(panel) {
    closeMobileLayerDrawer();
    const locationPanel = document.getElementById("location-panel");
    panel.hidden = false;
    panel.classList.add("is-open");
    if (isMobileLayout() && locationPanel) {
      locationPanel.classList.remove("is-mobile-open");
    }
    syncMobilePanelState();
  }

  function closeResultPanel(panel) {
    panel.classList.remove("is-open");
    panel.hidden = true;
    if (typeof resultPanelCloseHandler === "function") {
      resultPanelCloseHandler();
    }
    syncMobilePanelState();
  }

  function closeCurrentResultPanel() {
    const panel = document.getElementById("result-panel");
    if (panel) {
      closeResultPanel(panel);
    }
  }

  function showSavedParcelSelectionStatus(state, onRetry) {
    let chip = document.getElementById("saved-parcel-selection-status");
    if (!state && !chip) return;
    if (!chip) {
      chip = createElement("div", "saved-parcel-selection-status");
      chip.id = "saved-parcel-selection-status";
      chip.setAttribute("role", "status");
      chip.setAttribute("aria-live", "polite");
      document.getElementById("map").appendChild(chip);
    }
    chip.replaceChildren();
    if (!state) {
      chip.hidden = true;
      return;
    }
    chip.hidden = false;
    if (state === "loading") {
      const spinner = createElement("span", "saved-parcel-selection-spinner");
      spinner.setAttribute("aria-hidden", "true");
      chip.appendChild(spinner);
    }
    chip.appendChild(createElement("span", null, state === "loading"
      ? "กำลังโหลดข้อมูลแปลง..." : "โหลดข้อมูลแปลงไม่สำเร็จ"));
    if (state === "error" && typeof onRetry === "function") {
      const retry = createElement("button", "saved-parcel-selection-retry", "ลองอีกครั้ง");
      retry.type = "button";
      retry.addEventListener("click", onRetry);
      chip.appendChild(retry);
    }
  }

  function handleMobileLayoutChange() {
    syncMobilePanelState();
    applyLineSummaryButtonState();
    syncMobilePointActionBarVisibility();
  }

  if (mobileLayoutMediaQuery?.addEventListener) {
    mobileLayoutMediaQuery.addEventListener("change", handleMobileLayoutChange);
  } else if (mobileLayoutMediaQuery?.addListener) {
    mobileLayoutMediaQuery.addListener(handleMobileLayoutChange);
  } else {
    window.addEventListener("resize", handleMobileLayoutChange);
  }

  function appendField(parent, label, value, formatter, renderer) {
    const row = createElement("div", "result-field");
    const display = createElement("dd", "result-value");
    if (renderer) {
      const renderedValue = renderer(value);
      if (renderedValue.classList?.contains("coordinate-map-link")) row.classList.add("result-field--coordinate");
      display.appendChild(renderedValue);
    } else {
      display.textContent = formatter ? formatter(value) : formatters.formatValue(value);
    }
    row.append(createElement("dt", "result-label", label), display);
    parent.appendChild(row);
  }

  function appendSection(parent, title, fields) {
    const section = createElement("section", "result-section");
    section.append(createElement("h3", null, title));
    const list = createElement("dl", "result-list");
    fields.forEach((field) => appendField(list, field.label, field.value, field.formatter, field.renderer));
    section.appendChild(list);
    parent.appendChild(section);
  }

  function createCoordinateMapLink(point, label) {
    const isAndroid = /Android/i.test(window.navigator?.userAgent || "");
    const href = formatters.coordinateMapHref(point, { isAndroid, label });
    if (!href) return createElement("span", null, TEXT.empty);
    const latitude = point.latitude ?? point.lat;
    const longitude = point.longitude ?? point.lng;
    const display = formatters.formatRepresentativePoint({ latitude, longitude });
    const link = createElement("a", "coordinate-map-link", display);
    link.href = href;
    link.setAttribute("aria-label", `เปิดพิกัด ${display} ในแผนที่`);
    if (!isAndroid) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
    return link;
  }

  function formatYearRange(dataPeriod) {
    if (!dataPeriod || !dataPeriod.startYear || !dataPeriod.endYear) {
      return TEXT.empty;
    }
    return `${dataPeriod.startYear}–${dataPeriod.endYear}`;
  }

  function formatYears(years) {
    return Array.isArray(years) && years.length ? years.join(", ") : TEXT.empty;
  }

  function formatCheckedAt(value) {
    if (!value) {
      return TEXT.empty;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return TEXT.empty;
    }
    return new Intl.DateTimeFormat("th-TH", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  }

  function formatWeatherTemperature(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) {
      return TEXT.empty;
    }
    return `${Number.isInteger(number) ? number.toFixed(0) : number.toFixed(1)} °C`;
  }

  function formatWeatherProbability(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) {
      return TEXT.empty;
    }
    return `${Math.round(Math.min(Math.max(number, 0), 100))}%`;
  }

  function formatWeatherUpdatedAt(value) {
    if (!value) {
      return TEXT.empty;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return TEXT.empty;
    }
    const parts = new Intl.DateTimeFormat("th-TH-u-ca-buddhist", {
      timeZone: "Asia/Bangkok",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(date);
    const getPart = (type) => parts.find((part) => part.type === type)?.value || "";
    return `${getPart("day")} ${getPart("month")} ${getPart("year")} ${getPart("hour")}:${getPart("minute")} น.`;
  }

  function createAgriculturalWeatherCard(weather) {
    const card = createElement("section", "parcel-result-card agricultural-weather-card");
    card.appendChild(createElement("h3", "parcel-result-card-title", "พยากรณ์อากาศวันนี้"));
    const body = createElement("div", "parcel-result-card-body");

    if (!weather || weather.status !== "AVAILABLE") {
      body.appendChild(createElement("p", "result-message", "ไม่สามารถโหลดข้อมูลสภาพอากาศได้ในขณะนี้"));
      card.appendChild(body);
      return card;
    }

    const currentGroup = createElement("section", "summary-card-group");
    currentGroup.appendChild(createElement("h4", null, "สภาพอากาศขณะนี้"));
    const currentList = createElement("dl", "summary-card-list");
    currentList.appendChild(createSummaryRow("อุณหภูมิ", weather.temperatureC, formatWeatherTemperature));
    currentGroup.appendChild(currentList);

    const trendGroup = createElement("section", "summary-card-group");
    trendGroup.appendChild(createElement("h4", null, "อีก 1 ชั่วโมงข้างหน้า"));
    const trendList = createElement("dl", "summary-card-list");
    trendList.appendChild(
      createSummaryRow(
        "โอกาสฝนตก",
        weather.nextHourPrecipitationProbabilityPercent,
        formatWeatherProbability,
      ),
    );
    trendGroup.appendChild(trendList);

    const metaList = createElement("dl", "summary-card-list");
    metaList.append(
      createSummaryRow("อัปเดตล่าสุด", weather.updatedAt, formatWeatherUpdatedAt),
      createSummaryRow("แหล่งข้อมูล", weather.source || "Open-Meteo"),
    );

    body.append(currentGroup, trendGroup, metaList);
    card.appendChild(body);
    return card;
  }

  function buildFloodHazardSummary(flood) {
    if (!flood || flood.status === "unavailable") {
      return "ยังไม่สามารถตรวจสอบประวัติน้ำท่วมซ้ำซากได้ในขณะนี้";
    }
    if (flood.status === "detected") {
      return `พบประวัติน้ำท่วมซ้ำซาก ${flood.yearsDetected?.length || 0} ปี จากข้อมูลย้อนหลังช่วงปี ${formatYearRange(flood.dataPeriod)}`;
    }
    return "ไม่พบประวัติน้ำท่วมซ้ำซาก ณ ตำแหน่งนี้ในชุดข้อมูล GISTDA";
  }

  function buildDroughtHazardSummary(drought) {
    if (!drought || drought.status === "unavailable") {
      return "ยังไม่สามารถตรวจสอบประวัติภัยแล้งซ้ำซากได้ในขณะนี้";
    }
    if (drought.status === "detected") {
      return `พบประวัติภัยแล้งซ้ำซาก ${drought.yearsDetected?.length || 0} ปี จากข้อมูลย้อนหลังช่วงปี ${formatYearRange(drought.dataPeriod)}`;
    }
    return "ไม่พบประวัติภัยแล้งซ้ำซาก ณ ตำแหน่งนี้ในชุดข้อมูล GISTDA";
  }

  function appendHazardSubsection(parent, title, fields, className) {
    const section = createElement("section", className || "summary-card-group");
    section.append(createElement("h4", null, title));
    const list = createElement("dl", "summary-card-list");
    fields
      .filter((field) => field.value !== null && field.value !== undefined && field.value !== "")
      .forEach((field) => list.appendChild(createSummaryRow(field.label, field.value, field.formatter)));
    section.appendChild(list);
    parent.appendChild(section);
  }

  function renderHazardHistorySection(hazardHistory) {
    if (!hazardHistory) {
      return null;
    }

    const section = createElement("section", "parcel-result-card hazard-history-section");
    const body = createElement("div", "parcel-result-card-body parcel-hazard-card-body");
    const flood = hazardHistory.floodRecurrence || {};
    const drought = hazardHistory.droughtRecurrence || {};
    const floodYearsCount = flood.yearsDetected?.length || 0;
    const droughtYearsCount = drought.yearsDetected?.length || 0;
    const floodFields = [
      { label: "ผลตรวจสอบ", value: buildFloodHazardSummary(flood) },
      { label: "ปีที่พบ", value: flood.status === "detected" ? formatYears(flood.yearsDetected) : null },
      {
        label: "ค่าความถี่จากชุดข้อมูล",
        value: flood.status === "detected" && flood.frequency !== floodYearsCount ? flood.frequency : null,
      },
      { label: "แหล่งข้อมูล", value: flood.source || "GISTDA" },
      { label: "ตรวจสอบเมื่อ", value: flood.checkedAt, formatter: formatCheckedAt },
    ];
    const droughtFields = [
      { label: "ผลตรวจสอบ", value: buildDroughtHazardSummary(drought) },
      { label: "ปีที่พบ", value: drought.status === "detected" ? formatYears(drought.yearsDetected) : null },
      {
        label: "จำนวนเหตุการณ์ตามชุดข้อมูล",
        value: drought.status === "detected" && drought.totalOccurrences !== droughtYearsCount
          ? drought.totalOccurrences
          : null,
      },
      { label: "แหล่งข้อมูล", value: drought.source || "GISTDA" },
      { label: "ตรวจสอบเมื่อ", value: drought.checkedAt, formatter: formatCheckedAt },
    ];

    section.append(createElement("h3", "parcel-result-card-title", "ประวัติภัยของพื้นที่"));
    appendHazardSubsection(body, "พื้นที่น้ำท่วมซ้ำซาก (10 ปีล่าสุด)", floodFields, "summary-card-group parcel-hazard-subcard");
    appendHazardSubsection(body, "ประวัติภัยแล้งซ้ำซากระดับตำบล", droughtFields, "summary-card-group parcel-hazard-subcard");
    section.appendChild(body);
    return section;
  }

  function createSummaryRow(label, value, formatter) {
    const row = createElement("div", "summary-card-row");
    row.append(
      createElement("dt", "summary-card-label", label),
      createElement(
        "dd",
        "summary-card-value",
        formatter ? formatter(value) : formatters.formatValue(value),
      ),
    );
    return row;
  }

  function appendSummaryGroup(parent, title, rows) {
    const group = createElement("section", "summary-card-group");
    group.append(createElement("h4", null, title));
    const list = createElement("dl", "summary-card-list");
    rows.forEach((row) => list.appendChild(createSummaryRow(row.label, row.value, row.formatter)));
    group.appendChild(list);
    parent.appendChild(group);
  }

  function formatSource(source) {
    if (source === "map") {
      return TEXT.mapSource;
    }
    if (source === "drag") {
      return TEXT.dragSource;
    }
    if (source === "gps") {
      return TEXT.gpsSource;
    }
    if (source === "detail-link") {
      return TEXT.detailLinkSource;
    }
    return TEXT.empty;
  }

  function formatSuitabilityClass(classValue, label) {
    if (!classValue) {
      return null;
    }
    return `${classValue} — ${label || suitabilityLabels[classValue] || classValue}`;
  }

  function getPointSuitabilityText(data, crop) {
    const item = crop === "maize" ? data.maizeLandSuitability || {} : data.riceLandSuitability || {};
    if (!item.class) {
      return crop === "maize" ? TEXT.pointNoMaizeCoverage : TEXT.pointNoRiceCoverage;
    }
    return formatSuitabilityClass(item.class, item.label);
  }

  function describeSuitabilityCoverage(data, noCoverageText) {
    if (!data || !Array.isArray(data.classes) || data.classes.length === 0) {
      return {
        headline: noCoverageText,
        items: [],
      };
    }

    const classes = data.classes.slice().sort((left, right) => {
      return (right.percentOfParcel || 0) - (left.percentOfParcel || 0);
    });
    const primary = classes[0];
    const primaryPercent = formatters.formatPercent(primary.percentOfParcel);

    if (classes.length === 1 && Number(primary.percentOfParcel) >= 99.995) {
      return {
        headline: `พื้นที่ทั้งหมดอยู่ในระดับ ${formatSuitabilityClass(primary.class, primary.label)} (${primaryPercent})`,
        items: classes,
      };
    }

    return {
      headline: `พื้นที่ส่วนใหญ่อยู่ในระดับ ${formatSuitabilityClass(primary.class, primary.label)} (${primaryPercent})`,
      secondary:
        classes.length > 1
          ? `รองลงมา ${formatSuitabilityClass(classes[1].class, classes[1].label)} (${formatters.formatPercent(classes[1].percentOfParcel)})`
          : null,
      items: classes,
    };
  }

  function createPanel(id, className, titleText) {
    const panel = createElement("aside", className);
    panel.id = id;
    panel.setAttribute("aria-live", "polite");

    const header = createElement("div", "panel-header");
    header.appendChild(createElement("h2", null, titleText));

    const content = createElement("div", "panel-content");
    content.id = `${id}-content`;

    panel.append(header, content);
    return panel;
  }

  function ensureSidebar() {
    let sidebar = document.getElementById("app-sidebar");
    if (sidebar) {
      return sidebar;
    }

    sidebar = createElement("div", "app-sidebar");
    sidebar.id = "app-sidebar";
    document.body.appendChild(sidebar);
    syncSidebarLayoutState();
    return sidebar;
  }

  function ensureLocationPanel() {
    let panel = document.getElementById("location-panel");
    if (panel) {
      return panel;
    }

    const sidebar = ensureSidebar();
    panel = createPanel("location-panel", "location-panel", TEXT.locationTitle);
    const header = panel.querySelector(".panel-header");
    const closeButton = createElement("button", "panel-close panel-icon-action panel-close-icon location-panel-close");
    closeButton.type = "button";
    setCloseIcon(closeButton, "ปิดหน้าต่างเลือกตำแหน่ง");
    closeButton.addEventListener("click", (event) => {
      event.stopPropagation();
      closeMobileLocationPanel();
    });
    header.appendChild(closeButton);
    const content = panel.querySelector("#location-panel-content");
    const status = createElement("p", "location-status", TEXT.noSelection);
    status.id = "location-status";
    const instruction = createElement("p", "location-instruction", TEXT.instruction);
    instruction.id = "location-instruction";
    const list = createElement("dl", "location-list");
    list.id = "location-values";
    updateLocationList(list, null);

    const actions = createElement("div", "location-actions");
    const confirmButton = createElement("button", "panel-button primary", TEXT.confirm);
    uiIcons.setActionLabel(confirmButton, TEXT.confirm);
    confirmButton.type = "button";
    confirmButton.id = "confirm-location-button";
    confirmButton.disabled = true;
    const lineSummaryButton = createElement(
      "button",
      "panel-button secondary line-summary-button",
      TEXT.lineSummary,
    );
    uiIcons.setActionLabel(lineSummaryButton, TEXT.lineSummary);
    lineSummaryButton.type = "button";
    lineSummaryButton.id = "line-summary-button";
    lineSummaryButton.hidden = true;
    lineSummaryButton.disabled = true;
    lineSummaryButton.dataset.lineSummaryButton = "true";
    lineSummaryButton.setAttribute("aria-controls", "line-summary-status");
    lineSummaryButton.setAttribute("aria-label", TEXT.lineSummary);
    lineSummaryButton.setAttribute("aria-busy", "false");
    bindLineSummaryButton(lineSummaryButton);
    const lineSummaryStatus = createElement("p", "line-summary-status");
    lineSummaryStatus.id = "line-summary-status";
    lineSummaryStatus.hidden = true;
    lineSummaryStatus.setAttribute("aria-live", "polite");
    lineSummaryStatus.setAttribute("role", "status");
    actions.append(confirmButton, lineSummaryButton);

    content.append(status, instruction, list, actions, lineSummaryStatus);
    sidebar.appendChild(panel);
    ensureMobileLocationLauncher();
    syncMobilePanelState();
    return panel;
  }

  function ensureResultPanel() {
    let panel = document.getElementById("result-panel");
    if (panel) {
      return panel;
    }

    const sidebar = ensureSidebar();
    panel = createPanel("result-panel", "result-panel", TEXT.pointResultTitle);
    panel.hidden = true;
    const header = panel.querySelector(".panel-header");
    const returnButton = createElement("button", "panel-close panel-icon-action result-panel-icon-action result-panel-return", "แปลงของฉัน");
    returnButton.id = "result-panel-return-button";
    returnButton.type = "button";
    returnButton.hidden = true;
    returnButton.setAttribute("aria-label", "กลับไปแปลงของฉัน");
    returnButton.title = "กลับไปแปลงของฉัน";
    returnButton.replaceChildren(uiIcons.create("ellipsis-vertical"));
    returnButton.addEventListener("click", () => {
      if (savedParcelPanelActions.onReturn && savedParcelPanelParcel) {
        savedParcelPanelActions.onReturn(savedParcelPanelParcel);
      }
    });
    const closeButton = createElement("button", "panel-close panel-icon-action panel-close-icon result-panel-close");
    closeButton.type = "button";
    setCloseIcon(closeButton, "ปิดหน้าต่างผลการตรวจสอบ");
    closeButton.addEventListener("click", () => {
      closeResultPanel(panel);
    });
    header.append(returnButton, closeButton);
    sidebar.appendChild(panel);
    syncSidebarLayoutState();
    return panel;
  }

  function setResultPanelTitle(panel, title) {
    panel?.querySelector("#mobile-parcel-save-button")?.remove();
    const returnButton = panel?.querySelector("#result-panel-return-button");
    if (returnButton) {
      returnButton.hidden = true;
    }
    savedParcelPanelParcel = null;
    const heading = panel?.querySelector(".panel-header h2");
    if (heading) {
      heading.textContent = title;
    }
  }

  function updateLocationList(list, location) {
    list.replaceChildren();
    appendField(list, "ละติจูด", location?.lat, formatters.formatCoordinate);
    appendField(list, "ลองจิจูด", location?.lng, formatters.formatCoordinate);
    appendField(list, "แหล่งที่มา", location?.source, formatSource);
  }

  function updateLocationValues(location) {
    const values = document.getElementById("location-values");
    if (values) {
      updateLocationList(values, location);
    }
  }

  function setLocationStatus(message, instruction) {
    ensureLocationPanel();
    document.getElementById("location-status").textContent = message;
    document.getElementById("location-instruction").textContent = instruction || TEXT.instruction;
  }

  function clearPointSelectionDisplay() {
    updateLocationValues(null);
    setLocationStatus("ยังไม่ได้เลือกตำแหน่ง");
  }

  function setConfirmEnabled(isEnabled) {
    ensureLocationPanel();
    document.getElementById("confirm-location-button").disabled = !isEnabled;
  }

  function setLocationActionsEnabled(isEnabled) {
    ensureLocationPanel();
    locationActionsEnabled = Boolean(isEnabled);
    const launcher = ensureMobileLocationLauncher();
    launcher.disabled = !locationActionsEnabled || launcher.getAttribute("aria-busy") === "true";
    document.getElementById("confirm-location-button").disabled = !isEnabled;
  }

  function getLineSummaryButton() {
    const panel = ensureLocationPanel();
    return panel.querySelector("#line-summary-button");
  }

  function getLineSummaryStatus() {
    const panel = ensureLocationPanel();
    return panel.querySelector("#line-summary-status");
  }

  function applyLineSummaryButtonState() {
    const panel = ensureLocationPanel();
    const actions = panel.querySelector(".location-actions");
    const desktopButton = getLineSummaryButton();
    const mobileButton = ensureMobileLineSummaryButton();
    const isVisible = Boolean(latestLineSummaryButtonState.visible);
    const text = latestLineSummaryButtonState.text || TEXT.lineSummary;
    const isEnabled = Boolean(latestLineSummaryButtonState.enabled);
    const isBusy = Boolean(latestLineSummaryButtonState.busy);
    const isMobile = isMobileLayout();

    if (actions) {
      actions.classList.toggle("has-line-summary", isVisible && !isMobile);
    }

    [desktopButton, mobileButton].forEach((button) => {
      button.hidden =
        !isVisible ||
        (button === desktopButton && isMobile) ||
        (button === mobileButton && !isMobile);
      button.disabled = !isEnabled;
      uiIcons.setActionLabel(button, text, "line");
      button.setAttribute("aria-busy", isBusy ? "true" : "false");
      bindLineSummaryButton(button);
    });

    if (!isVisible) {
      clearLineSummaryStatus();
    }

    syncMobilePointActionBarVisibility();
  }

  function setLineSummaryButtonState(options = {}) {
    latestLineSummaryButtonState = {
      visible: Boolean(options.visible),
      enabled: Boolean(options.enabled),
      text: options.text || TEXT.lineSummary,
      busy: Boolean(options.busy),
    };
    applyLineSummaryButtonState();
  }

  function setLineSummaryHandler(handler) {
    lineSummaryClickHandler = typeof handler === "function" ? handler : null;
    bindLineSummaryButton(getLineSummaryButton());
    bindLineSummaryButton(ensureMobileLineSummaryButton());
  }

  function showLineSummaryStatus(message, tone) {
    [getLineSummaryStatus(), ensureMobileLineSummaryStatus()].forEach((status) => {
      status.textContent = message || "";
      status.hidden = !message || (status.id === "mobile-line-summary-status" && !isMobileLayout());
      status.classList.toggle("is-success", tone === "success");
      status.classList.toggle("is-error", tone === "error");
    });
    syncMobilePointActionBarVisibility();
  }

  function clearLineSummaryStatus() {
    showLineSummaryStatus("");
  }

  function setupLocationPanel({ onLocate, onConfirm }) {
    const panel = ensureLocationPanel();
    mobileLocationLauncherAction = onLocate;
    panel.querySelector("#confirm-location-button").addEventListener("click", onConfirm);
    const mobileConfirmButton = ensureMobilePointConfirmButton();
    mobileConfirmButton.addEventListener("click", onConfirm);
    return panel;
  }

  function syncMobilePointConfirmButton(options = {}) {
    const button = ensureMobilePointConfirmButton();
    const resultPanel = document.getElementById("result-panel");
    const isResultOpen = Boolean(resultPanel && resultPanel.classList.contains("is-open"));
    const isLoading = Boolean(options.isLoading);
    const isLiffMode = Boolean(options.isLiffMode);
    const shouldShow =
      isMobileLayout() &&
      !Boolean(options.isBlocked) &&
      (isLiffMode
        ? Boolean(options.hasSelectedPoint)
        : Boolean(options.hasPendingPoint) && !isResultOpen);

    button.hidden = !shouldShow;
    button.disabled = isLoading;
    uiIcons.setActionLabel(
      button,
      isLoading ? "กำลังตรวจสอบ..." : "ยืนยันตำแหน่ง",
      isLoading ? "spinner" : "confirm",
    );
    button.querySelector?.('svg[data-icon="spinner"]')?.classList?.add("ui-icon-spin");
    button.setAttribute("aria-busy", isLoading ? "true" : "false");
    syncMobilePointActionBarVisibility();
  }

  function setResultPanelState(messages) {
    const panel = ensureResultPanel();
    setResultPanelTitle(panel, TEXT.pointResultTitle);
    const content = panel.querySelector("#result-panel-content");
    const messageList = Array.isArray(messages) ? messages : [messages];
    content.replaceChildren();
    content.scrollTop = 0;
    messageList.forEach((message) => {
      content.appendChild(createElement("p", "result-message", message));
    });
    openResultPanel(panel);
  }

  function showGpsLoading() {
    setMobileLocationLauncherLoading(true);
    setLocationStatus(TEXT.gpsLoading);
  }

  function showGpsReady(location) {
    setMobileLocationLauncherLoading(false);
    updateLocationValues(location);
    setLocationStatus(TEXT.gpsReady);
    setConfirmEnabled(true);
    openDesktopLocationPanel();
  }

  function showMapSelectionReady(location) {
    updateLocationValues(location);
    setLocationStatus(TEXT.mapReady);
    setConfirmEnabled(true);
    openDesktopLocationPanel();
  }

  function showDragSelectionReady(location) {
    updateLocationValues(location);
    setLocationStatus(TEXT.dragReady);
    setConfirmEnabled(true);
    openDesktopLocationPanel();
  }

  function showLocationMessage(message) {
    setMobileLocationLauncherLoading(false);
    setLocationStatus(message);
  }

  function showSavedParcelAction(panel, parcel) {
    savedParcelPanelParcel = parcel;
    panel.querySelector("#result-panel-return-button").hidden = !parcel;
  }

  let mapNoticeTimer = null;
  function showMapNotice(message) {
    let notice = document.getElementById("map-action-notice");
    if (!notice) {
      notice = createElement("div", "map-action-notice");
      notice.id = "map-action-notice";
      notice.setAttribute("role", "status");
      notice.setAttribute("aria-live", "polite");
      document.body.appendChild(notice);
    }
    window.clearTimeout(mapNoticeTimer);
    notice.textContent = message;
    notice.hidden = false;
    mapNoticeTimer = window.setTimeout(() => { notice.hidden = true; }, 5000);
  }

  function getGeolocationErrorMessage(error) {
    if (!window.isSecureContext) {
      return TEXT.secureContext;
    }
    if (!error) {
      return TEXT.positionUnavailable;
    }
    if (error.code === error.PERMISSION_DENIED) {
      return TEXT.permissionDenied;
    }
    if (error.code === error.POSITION_UNAVAILABLE) {
      return TEXT.positionUnavailable;
    }
    if (error.code === error.TIMEOUT) {
      return TEXT.timeout;
    }
    return TEXT.positionUnavailable;
  }

  function showAnalysisLoading() {
    setResultPanelState(TEXT.apiLoading);
  }

  function showApiError() {
    if (isMobileLayout()) {
      const resultPanel = document.getElementById("result-panel");
      if (resultPanel) {
        resultPanel.classList.remove("is-open");
      }
      setLocationStatus(TEXT.apiError);
      openMobileLocationPanel();
      return;
    }
    setResultPanelState(TEXT.apiError);
  }

  function showNoDataResult() {
    setResultPanelState([TEXT.noGisData, TEXT.phayaoCoverage]);
  }

  function getPointSuitabilityDisplay(item, noCoverageText) {
    if (!item || !item.class) {
      return {
        grade: "ไม่มีข้อมูล",
        label: noCoverageText,
        className: suitabilityClasses.NO_COVERAGE,
      };
    }

    return {
      grade: item.class,
      label: formatSuitabilityClass(item.class, item.label),
      className: suitabilityClasses[item.class] || suitabilityClasses.NO_COVERAGE,
    };
  }

  function hasPointSuitabilityData(item) {
    return Boolean(item && item.class);
  }

  function legacyRenderPointSuitabilitySummaryCard(data) {
    const card = createElement("article", "suitability-summary-card");
    const header = createElement(
      "header",
      `suitability-card-header ${getPointSuitabilityDisplay(
        data.riceLandSuitability,
        TEXT.pointNoRiceCoverage,
      ).className}`,
    );
    const body = createElement("section", "suitability-card-body");
    const riceDisplay = getPointSuitabilityDisplay(
      data.riceLandSuitability,
      TEXT.pointNoRiceCoverage,
    );
    const maizeDisplay = getPointSuitabilityDisplay(
      data.maizeLandSuitability,
      TEXT.pointNoMaizeCoverage,
    );

    header.append(
      createElement("div", "suitability-grade", riceDisplay.grade),
      createElement("div", "suitability-label", TEXT.riceSuitabilityTitle),
    );

    appendSummaryGroup(body, TEXT.riceSuitabilityTitle, [
      { label: "แหล่งข้อมูล", value: data.riceLandSuitability?.sourceName },
    ]);

    appendSummaryGroup(body, TEXT.maizeSuitabilityTitle, [
      { label: "แหล่งข้อมูล", value: data.maizeLandSuitability?.sourceName },
    ]);

    appendSummaryGroup(body, "หมายเหตุ", [
      { label: "คำอธิบาย", value: TEXT.riceSuitabilitySource },
    ]);

    card.append(header, body);
    return card;
  }

  function legacyRenderResultPanel(data) {
    const panel = ensureResultPanel();
    setResultPanelTitle(panel, TEXT.pointResultTitle);
    const content = panel.querySelector("#result-panel-content");
    const payload = data || {};
    const location = payload.location || {};
    const soil = payload.soil || {};
    const water = payload.water || {};
    const nearestStream = water.nearestStream || {};
    const nearestIrrigationCanal = water.nearestIrrigationCanal || {};
    const clickedPoint = payload.clickedPoint || {};

    content.replaceChildren();
    content.scrollTop = 0;

    if (!payload || payload.found === false) {
      if (payload && payload.found === false) {
        content.appendChild(createElement("p", "result-message", TEXT.noGisData));
        content.appendChild(createElement("p", "result-message", TEXT.phayaoCoverage));
      } else {
        content.appendChild(createElement("p", "result-message", TEXT.notEvaluated));
      }
      const hazardSection = renderHazardHistorySection(payload.hazardHistory);
      if (hazardSection) {
        content.appendChild(hazardSection);
      }
      openResultPanel(panel);
      return;
    }

    content.appendChild(renderPointSuitabilitySummaryCard(payload));
    const hazardSection = renderHazardHistorySection(payload.hazardHistory);
    if (hazardSection) {
      content.appendChild(hazardSection);
    }

    appendSection(content, "ข้อมูลตำแหน่ง", [
      { label: "จังหวัด", value: location.province },
      { label: "อำเภอ", value: location.amphoe },
      { label: "ตำบล", value: location.tambon },
      { label: "ลุ่มน้ำหลัก", value: location.basin },
      { label: "ลุ่มน้ำย่อย", value: location.subBasin },
      { label: "พิกัด", value: clickedPoint, renderer: createCoordinateMapLink },
    ]);

    appendSection(content, "ข้อมูลชุดดิน", [
      { label: "รหัสชุดดิน", value: soil.seriesNo },
      { label: "ชื่อชุดดิน", value: soil.soilNameThai },
      { label: "การระบายน้ำ", value: soil.drainageDescriptionThai, formatter: formatters.formatDrainage },
      { label: "ความลึกของดิน", value: soil.depthDescriptionThai, formatter: formatters.formatSoilDepth },
      { label: "เนื้อดินชั้นบน", value: soil.surfaceTextureThai },
      { label: "ข้อมูลที่ยังขาด", value: soil.missingFields, formatter: formatters.formatMissingFields },
      { label: "สถานะข้อมูล", value: soil.dataStatus, formatter: formatters.formatStatus },
    ]);

    appendSection(content, "ข้อมูลน้ำ", [
      { label: "ลำน้ำใกล้ที่สุด", value: nearestStream.streamName },
      { label: "ประเภทลำน้ำ", value: nearestStream.streamType },
      { label: "ระยะห่างจากลำน้ำ", value: nearestStream.distanceM, formatter: formatters.formatDistance },
      { label: "คลองชลประทานใกล้ที่สุด", value: nearestIrrigationCanal.canalName },
      { label: "ระยะห่างจากคลอง", value: nearestIrrigationCanal.distanceM, formatter: formatters.formatDistance },
    ]);

    openResultPanel(panel);
  }

  function createPopupContent(data, options = {}) {
    const container = createElement("div", "map-popup");
    const title = createElement("h3", null, "ข้อมูลตำแหน่ง");
    const location = data.location || {};
    const soil = data.soil || {};
    const list = createElement("dl", "popup-list");

    appendField(list, "ตำบล", location.tambon);
    appendField(list, "อำเภอ", location.amphoe);
    appendField(list, "ชุดดิน", soil.soilNameThai);
    appendField(list, "ข้าว", getPointSuitabilityText(data, "rice"));
    appendField(list, "ข้าวโพด", getPointSuitabilityText(data, "maize"));

    if (typeof options.onOpenResult === "function") {
      const button = createElement("button", "point-popup-result-button", "ดูผลการตรวจสอบตำแหน่ง");
      button.type = "button";
      button.setAttribute("aria-label", "เปิดผลการตรวจสอบตำแหน่ง");
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        options.onOpenResult();
      });
      container.append(title, list, button);
      return container;
    }

    container.append(title, list);
    return container;
  }

  function isTemporaryParcelPanelOpen() {
    return Boolean(parcelControlState.parcelPanel && !parcelControlState.parcelPanel.hidden);
  }

  function openTemporaryParcelPanel() {
    if (!parcelControlState.parcelPanel || !parcelControlState.temporaryParcelButton || parcelControlState.temporaryParcelButton.hidden) {
      return;
    }

    if (window.MapParcelManagement && typeof window.MapParcelManagement.closeMyParcelsSheet === "function") {
      window.MapParcelManagement.closeMyParcelsSheet();
    }
    expandedTemporaryParcelId = null;
    collapseRenderedTemporaryParcelCards();
    parcelControlState.parcelPanel.hidden = false;
    parcelControlState.temporaryParcelButton.setAttribute("aria-expanded", "true");
  }

  function closeTemporaryParcelPanel() {
    if (!parcelControlState.parcelPanel || !parcelControlState.temporaryParcelButton) {
      return;
    }

    expandedTemporaryParcelId = null;
    collapseRenderedTemporaryParcelCards();
    parcelControlState.parcelPanel.hidden = true;
    parcelControlState.temporaryParcelButton.setAttribute("aria-expanded", "false");
    if (!parcelControlState.temporaryParcelButton.hidden) {
      parcelControlState.temporaryParcelButton.focus({ preventScroll: true });
    }
  }

  function toggleTemporaryParcelPanel() {
    if (isTemporaryParcelPanelOpen()) {
      closeTemporaryParcelPanel();
      return;
    }

    openTemporaryParcelPanel();
  }

  function updateParcelButtonVisibility() {
    const shouldHideControls = Boolean(parcelControlState.hideParcelButtons);
    if (parcelControlState.savedParcelButton) {
      parcelControlState.savedParcelButton.hidden =
        shouldHideControls || !parcelControlState.hasSavedParcels;
    }
    if (parcelControlState.temporaryParcelButton) {
      parcelControlState.temporaryParcelButton.hidden = true;
    }
    if (parcelControlState.parcelPanel) parcelControlState.parcelPanel.hidden = true;
  }

  function setSavedParcelsControlVisible(hasSavedParcels) {
    parcelControlState.hasSavedParcels = Boolean(hasSavedParcels);
    updateParcelButtonVisibility();
  }

  function syncTemporaryParcelsUI(parcelCount) {
    parcelControlState.hasTemporaryParcels = parcelCount > 0;
    updateParcelButtonVisibility();

    if (!parcelControlState.hasTemporaryParcels) {
      closeTemporaryParcelPanel();
    }
  }

  function collapseRenderedTemporaryParcelCards() {
    const container = parcelControlState.parcelList || document.getElementById("temporary-parcel-list");
    if (!container) {
      return;
    }

    container.querySelectorAll(".parcel-item").forEach((item) => {
      item.classList.remove("is-expanded");
    });
    container.querySelectorAll(".parcel-item-toggle").forEach((button) => {
      button.setAttribute("aria-expanded", "false");
    });
    container.querySelectorAll(".parcel-item-actions").forEach((actions) => {
      actions.hidden = true;
    });
    container.querySelectorAll(".parcel-item-chevron").forEach((chevron) => {
      uiIcons.setChevron(chevron, false);
    });
  }

  function renderTemporaryParcelList(parcels, handlers) {
    const container = parcelControlState.parcelList || document.getElementById("temporary-parcel-list");
    if (!container) {
      return;
    }
    const parcelCount = Array.isArray(parcels) ? parcels.length : 0;
    const hasParcels = parcelCount > 0;
    syncTemporaryParcelsUI(parcelCount);
    container.replaceChildren();

    if (!hasParcels) {
      container.appendChild(createElement("p", "parcel-empty", "ยังไม่มีพื้นที่แปลงชั่วคราว"));
      return;
    }

    if (expandedTemporaryParcelId && !parcels.some((parcel) => parcel.id === expandedTemporaryParcelId)) {
      expandedTemporaryParcelId = null;
    }

    parcels.forEach((parcel) => {
      const isExpanded = parcel.id === expandedTemporaryParcelId;
      const temporaryLabel = "แปลงใหม่";
      const parcelName = typeof parcel.name === "string" ? parcel.name.trim() : "";
      const item = createElement(
        "article",
        `parcel-item${parcel.isSelected ? " is-selected" : ""}${isExpanded ? " is-expanded" : ""}`,
      );
      const header = createElement("button", "parcel-item-header parcel-item-toggle");
      const actionsId = `temporary-parcel-actions-${parcel.id}`;
      const titleWrap = createElement("span", "parcel-item-title");
      const titleLine = createElement("span", "parcel-item-main");
      const chevron = createElement("span", "parcel-item-chevron");
      uiIcons.setChevron(chevron, isExpanded);
      header.type = "button";
      header.setAttribute("aria-expanded", isExpanded ? "true" : "false");
      header.setAttribute("aria-controls", actionsId);
      header.addEventListener("click", () => {
        expandedTemporaryParcelId = isExpanded ? null : parcel.id;
        renderTemporaryParcelList(parcels, handlers);
      });
      titleLine.appendChild(createElement("span", "parcel-item-index", temporaryLabel));
      if (parcelName) {
        titleLine.appendChild(createElement("span", "parcel-item-name", parcelName));
      }
      titleWrap.append(titleLine, createElement("span", "parcel-item-status", parcel.statusText));
      header.append(titleWrap, chevron);

      const actions = createElement("div", "parcel-item-actions");
      actions.id = actionsId;
      actions.hidden = !isExpanded;
      const makeButton = (label, onClick) => {
        const button = createElement("button", "parcel-action", label);
        uiIcons.setActionLabel(button, label);
        button.type = "button";
        button.addEventListener("click", (event) => {
          event.stopPropagation();
          onClick();
        });
        return button;
      };

      actions.append(
        makeButton("เลือก", () => handlers.onSelect(parcel.id)),
        makeButton("ซูม", () => handlers.onFocus(parcel.id)),
        makeButton("เปลี่ยนชื่อ", () => handlers.onRename(parcel.id)),
        makeButton("แก้ไขรายละเอียด", () => handlers.onEditDetails(parcel.id)),
        makeButton("แก้ไขขอบเขต", () => handlers.onEdit(parcel.id)),
        makeButton("วิเคราะห์ใหม่", () => handlers.onRetry(parcel.id)),
        makeButton("ลบ", () => handlers.onDelete(parcel.id)),
      );

      item.append(header, actions);
      container.appendChild(item);
    });
  }

  function createParcelSaveSummaryContent(summary) {
    const content = createElement("div", "parcel-save-alert-summary");
    if (summary.localOnly) {
      const message = summary.total > 0
        ? `แปลงนี้และรูปภาพ ${summary.total} รูปเก็บไว้ในเครื่องเรียบร้อย ระบบจะบันทึกขึ้นเซิร์ฟเวอร์ให้อัตโนมัติ ดูความคืบหน้าได้ที่ป้าย "รอบันทึก" บนแผนที่`
        : `แปลงนี้เก็บไว้ในเครื่องเรียบร้อย ระบบจะบันทึกขึ้นเซิร์ฟเวอร์ให้อัตโนมัติ ดูความคืบหน้าได้ที่ป้าย "รอบันทึก" บนแผนที่`;
      content.appendChild(createElement("p", null, message));
      return content;
    }
    const name = createElement("dl", "parcel-save-alert-summary-name");
    name.append(createElement("dt", null, "ชื่อแปลง"), createElement("dd", null, summary.parcelName || "ยังไม่ระบุ"));
    const data = createElement("div", `parcel-save-alert-summary-item ${summary.parcelSaved ? "is-success" : "is-pending"}`);
    data.append(createElement("strong", null, `${summary.parcelSaved ? "✓" : "!"} ${summary.editing ? "ข้อมูลแปลง" : "ข้อมูลและขอบเขตแปลง"}`),
      createElement("p", null, summary.parcelSaved ? "บันทึกเรียบร้อยแล้ว" : "ยังไม่ได้ยืนยันการบันทึก"));
    const photos = createElement("div", `parcel-save-alert-summary-item ${summary.total && summary.succeeded === summary.total ? "is-success" : "is-pending"}`);
    photos.append(createElement("strong", null, "รูปภาพ"), createElement("p", null,
      summary.editing ? `มีรูปภาพในแปลง ${summary.photoCount}/5 รูป`
        : summary.total ? `บันทึกสำเร็จ ${summary.succeeded}/${summary.total} รูป` : "ไม่ได้แนบรูปภาพ"));
    [["failed", "ไม่สำเร็จ"], ["ambiguous", "รอตรวจสอบผล"], ["unprocessed", "ยังไม่ได้ดำเนินการ"]].forEach(([key, label]) => {
      if (summary[key] > 0) photos.appendChild(createElement("p", null, `${label} ${summary[key]} รูป`));
    });
    content.append(name, data, photos);
    if (summary.parcelSaved !== true) {
      content.appendChild(createElement("p", "parcel-save-alert-summary-note", "ข้อมูลและรูปภาพยังเก็บไว้ในเครื่อง กรุณาตรวจสอบรายการรอบันทึกก่อนดำเนินการต่อ"));
    }
    if (summary.parcelSaved && summary.succeeded < summary.total) {
      content.appendChild(createElement("p", "parcel-save-alert-summary-note", "ตรวจสอบรูปได้ใน “แปลงของฉัน” ก่อนเพิ่มรูปอีกครั้ง"));
    }
    return content;
  }

  function createParcelSaveProgress({ editing = false } = {}) {
    const alert = window.Swal;
    if (typeof alert?.fire !== "function") {
      throw new Error("โหลดหน้าต่างสถานะไม่สำเร็จ กรุณารีเฟรชหน้าแล้วลองอีกครั้ง");
    }
    const sharedOptions = {
      heightAuto: false,
      scrollbarPadding: false,
      returnFocus: false,
      allowOutsideClick: false,
      buttonsStyling: false,
      customClass: {
        container: "parcel-save-alert-container",
        popup: "parcel-save-alert",
        confirmButton: "panel-button parcel-save-alert-confirm",
        loader: "parcel-save-alert-loader",
      },
    };
    alert.fire({
      ...sharedOptions,
      titleText: editing ? "กำลังบันทึกการแก้ไข" : "กำลังบันทึกแปลง",
      text: editing ? "กำลังตรวจสอบรายการแก้ไข..." : "กำลังเริ่มบันทึกแปลง...",
      footer: "กรุณารอจนเสร็จ และอย่าเพิ่งปิดหน้านี้",
      showConfirmButton: false,
      allowEscapeKey: false,
      didOpen: (popup) => {
        if (alert.getPopup() !== popup || !popup.isConnected) return;
        popup.setAttribute("aria-busy", "true");
        const message = alert.getHtmlContainer();
        message.setAttribute("role", "status");
        message.setAttribute("aria-live", "polite");
        message.setAttribute("aria-atomic", "true");
        alert.showLoading();
      },
    });
    const progressPopup = alert.getPopup();
    const progressMessage = alert.getHtmlContainer();
    return {
      update(text) {
        // Swal.update re-renders actions and hides them when all buttons are hidden,
        // including the loader. Change only the status text to keep it spinning.
        if (alert.getPopup() === progressPopup && progressMessage) progressMessage.textContent = text;
      },
      finish(state, text, summary) {
        if (!editing && summary && !summary.localOnly && summary.parcelSaved !== true) state = "attention";
        return alert.fire({
          ...sharedOptions,
          titleText: editing ? state === "success" ? "บันทึกการแก้ไขสำเร็จ"
            : state === "partial" ? "บันทึกการแก้ไขยังไม่ครบ" : "บันทึกการแก้ไขไม่สำเร็จ"
            : summary?.localOnly ? "บันทึกไว้ในเครื่องแล้ว" : state === "attention" ? "บันทึกไว้ในเครื่องแล้ว ต้องตรวจสอบ" : state === "success" ? "บันทึกแปลงสำเร็จ"
            : state === "partial" ? summary && summary.succeeded < summary.total
              ? "บันทึกแปลงแล้ว รูปภาพยังไม่ครบ" : "บันทึกแปลงแล้ว แต่ยังไม่ครบทุกขั้นตอน" : "บันทึกยังไม่สำเร็จ",
          ...(summary ? { html: createParcelSaveSummaryContent(summary) } : { text }),
          icon: state === "success" ? "success" : ["partial", "attention"].includes(state) ? "warning" : "error",
          iconColor: state === "success" ? "#0f766e" : ["partial", "attention"].includes(state) ? "#925600" : "#b91c1c",
          confirmButtonText: "ตกลง",
          allowEscapeKey: true,
        });
      },
    };
  }

  function promptParcelName(options) {
    return new Promise((resolve) => {
      const previousFocus = document.activeElement;
      const backdrop = createElement("div", "parcel-modal-backdrop");
      const modal = createElement("div", "parcel-modal");
      modal.classList.add("parcel-input-modal");
      const title = createElement("h3", null, options?.title || TEXT.parcelNameField);
      title.id = `parcel-modal-title-${Date.now()}`;
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-labelledby", title.id);
      const label = createElement("label");
      label.appendChild(createElement("span", null, options?.allowPhotos ? "ชื่อแปลง" : TEXT.parcelNameField));
      const input = document.createElement("input");
      input.type = "text";
      input.name = "parcelName";
      input.value = options?.initialValue || "";
      input.maxLength = 120;
      label.appendChild(input);
      if (options?.allowPhotos) {
        input.placeholder = "เว้นว่างเพื่อตั้งชื่ออัตโนมัติ";
        label.appendChild(createElement("span", "parcel-name-help", "ไม่ระบุชื่อ ระบบจะตั้งชื่อแปลงให้อัตโนมัติ"));
      }
      const initialPhotos = options?.initialDetails?.photos || [];
      const photos = [...initialPhotos];
      const addedPhotos = [];
      const details = options?.allowPhotos ? createElement("div", "parcel-details-fields") : null;
      const detailInputs = {};
      const cultivationGroup = details ? createElement("section", "parcel-form-section") : null;
      const attachmentsGroup = details ? createElement("section", "parcel-form-section") : null;
      let waterField = null;
      let ownerField = null;
      if (details) {
        ownerField = window.MapUserProfile.createOwnerField(options.initialDetails || {});
        cultivationGroup.append(createElement("h4", "parcel-form-section-title", "ข้อมูลแปลงและการเพาะปลูก"), label);
        attachmentsGroup.append(createElement("h4", "parcel-form-section-title", "รูปภาพและหมายเหตุ"));
        details.append(ownerField.element, cultivationGroup);
        const today = new Date();
        const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
        const fields = [
          { key: "cropType", label: "ชนิดพืช", tag: "select" },
          { key: "riceVariety", label: "พันธุ์ *", tag: "input" },
          { key: "plantingDate", label: "วันที่ปลูก", tag: "input" },
        ];
        fields.forEach(({ key, label: fieldLabel, tag }) => {
          const field = createElement("label");
          field.appendChild(createElement("span", null, fieldLabel));
          const control = document.createElement(tag);
          control.name = key;
          if (key === "cropType") {
            [["rice", "ข้าว"], ["maize", "ข้าวโพด"]].forEach(([value, text]) => {
              const option = document.createElement("option");
              option.value = value;
              option.textContent = text;
              control.appendChild(option);
            });
          } else {
            control.type = key === "plantingDate" ? "date" : "text";
            if (key === "riceVariety") {
              control.maxLength = 120;
              control.required = true;
              control.setAttribute("aria-required", "true");
              control.placeholder = "พิมพ์ค้นหาหรือระบุชื่อพันธุ์";
            }
          }
          control.value = options.initialDetails?.[key] ?? (key === "plantingDate"
            ? localDate
            : key === "cropType" ? "rice" : "");
          detailInputs[key] = control;
          field.appendChild(control);
          cultivationGroup.appendChild(field);
        });
        window.MapCropVarieties.attach(detailInputs.riceVariety, detailInputs.cropType);
        waterField = window.MapParcelWater.create(options.initialDetails || {});
        details.appendChild(waterField.element);
      }
      let photoSection = null;
      let photoStrip = null;
      let photoCount = null;
      if (options?.allowPhotos) {
        photoSection = createElement("section", "parcel-photo-picker");
        photoSection.appendChild(createElement("h4", null, "รูปภาพแปลง"));
        const photoActions = createElement("div", "parcel-photo-picker-actions");
        function addInput(text, icon, capture, multiple) {
          const button = createElement("button", "panel-button secondary");
          button.type = "button";
          uiIcons.setLabel(button, icon, text);
          const picker = document.createElement("input");
          picker.type = "file";
          picker.accept = "image/*";
          picker.className = "parcel-photo-file-input";
          if (capture) picker.setAttribute("capture", "environment");
          if (multiple) picker.multiple = true;
          button.addEventListener("click", () => {
            if (photos.length >= 5) {
              error.textContent = "เลือกได้สูงสุด 5 รูป";
              return;
            }
            picker.click();
          });
          picker.addEventListener("change", () => {
            let exceeded = false;
            let idUnavailable = false;
            for (const file of picker.files || []) {
              if (!file.type.startsWith("image/")) continue;
              if (photos.length >= 5) {
                exceeded = true;
                continue;
              }
              const random = window.crypto;
              if (!random?.getRandomValues && !random?.randomUUID) {
                idUnavailable = true;
                break;
              }
              const clientPhotoId = random.randomUUID ? random.randomUUID() : (() => {
                const bytes = random.getRandomValues(new Uint8Array(16));
                bytes[6] = (bytes[6] & 0x0f) | 0x40;
                bytes[8] = (bytes[8] & 0x3f) | 0x80;
                const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
                return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
              })();
              const photo = { file, previewUrl: URL.createObjectURL(file), clientPhotoId };
              photos.push(photo);
              addedPhotos.push(photo);
            }
            picker.value = "";
            renderPendingPhotos();
            error.textContent = idUnavailable ? "ไม่สามารถสร้างรหัสรูปภาพได้ กรุณาลองใหม่" :
              exceeded ? "เลือกได้สูงสุด 5 รูป" : "";
          });
          photoActions.append(button, picker);
        }
        addInput("ถ่ายรูป", "camera", true, false);
        addInput("เลือกรูป", "images", false, true);
        photoStrip = createElement("div", "parcel-photo-strip");
        photoCount = createElement("p", "parcel-photo-count", "รูปภาพ 0/5 รูป");
        photoSection.append(photoActions, photoStrip, photoCount);
      }

      if (details) {
        const noteLabel = createElement("label");
        noteLabel.appendChild(createElement("span", null, "หมายเหตุ"));
        const noteInput = document.createElement("textarea");
        noteInput.name = "note";
        noteInput.maxLength = 5000;
        noteInput.placeholder = "เช่น พื้นที่ลุ่ม น้ำขังหลังฝนตก หรือมีทางน้ำผ่านแปลง";
        noteInput.value = options.initialDetails?.note || "";
        detailInputs.note = noteInput;
        noteLabel.appendChild(noteInput);
        attachmentsGroup.append(photoSection, noteLabel);
        details.appendChild(attachmentsGroup);
      }

      function renderPendingPhotos() {
        if (!photoStrip) return;
        photoStrip.replaceChildren();
        photos.forEach((photo, index) => {
          const card = createElement("div", "parcel-photo-item");
          const image = document.createElement("img");
          image.src = photo.previewUrl;
          image.alt = `รูปภาพแปลง ${index + 1}`;
          const remove = createElement("button", "parcel-photo-remove");
          remove.type = "button";
          remove.replaceChildren(uiIcons.create("close"));
          remove.setAttribute("aria-label", `ลบรูปภาพแปลง ${index + 1}`);
          remove.title = "ลบรูปภาพ";
          remove.addEventListener("click", () => {
            photos.splice(index, 1);
            renderPendingPhotos();
            error.textContent = "";
          });
          if (options?.canRemovePhoto && !options.canRemovePhoto(photo)) remove.disabled = true;
          card.append(image, remove);
          photoStrip.appendChild(card);
        });
        photoCount.textContent = `รูปภาพ ${photos.length}/5 รูป`;
      }
      renderPendingPhotos();
      if (options?.metadataReadonly) {
        [input, ...details.querySelectorAll('input,select,textarea,button')]
          .filter(control => !photoSection.contains(control)).forEach(control => { control.disabled = true; });
      }
      const error = createElement("p", "parcel-modal-error", "");
      error.setAttribute("role", "status");
      error.setAttribute("aria-live", "polite");
      const actions = createElement("div", "parcel-modal-actions");
      const cancelButton = createElement("button", "panel-close panel-icon-action panel-close-icon");
      cancelButton.replaceChildren(uiIcons.create("close"));
      cancelButton.setAttribute("aria-label", "ยกเลิก");
      cancelButton.title = "ยกเลิก";
      cancelButton.type = "button";
      const confirmButton = createElement(
        "button",
        "panel-button",
        options?.confirmText || "บันทึก",
      );
      uiIcons.setActionLabel(confirmButton, options?.confirmText || "บันทึก", "save");
      confirmButton.type = "button";

      let submitting = false;
      let cancelling = false;
      let closed = false;
      let unlockViewport = null;
      const currentDetails = () => ({
        name: input.value.trim(), photos,
        cropType: detailInputs.cropType.value,
        riceVariety: detailInputs.riceVariety.value.trim(),
        plantingDate: detailInputs.plantingDate.value,
        note: detailInputs.note.value.trim(),
        ...waterField.read(),
        ...ownerField.read(),
      });
      const close = (result, photoHandling = "normal") => {
        if (closed) return;
        closed = true;
        unlockViewport?.();
        backdrop.remove();
        if (photoHandling === "normal") {
          if (!result) addedPhotos.forEach((photo) => URL.revokeObjectURL(photo.previewUrl));
          else [...initialPhotos, ...addedPhotos].filter((photo) => !photos.includes(photo)).forEach((photo) => URL.revokeObjectURL(photo.previewUrl));
        } else if (photoHandling === "preserve" || photoHandling === "released") {
          [...initialPhotos, ...addedPhotos].filter((photo) => !photos.includes(photo))
            .forEach((photo) => URL.revokeObjectURL(photo.previewUrl));
        }
        previousFocus?.focus?.();
        resolve(result && options?.allowPhotos ? currentDetails() : result);
      };

      const submit = async () => {
        if (submitting || cancelling || closed) return;
        const value = input.value.trim();
        if (!value && !options?.allowPhotos) {
          error.textContent = TEXT.parcelNameRequired;
          input.focus();
          return;
        }
        if (details && !detailInputs.riceVariety.value.trim()) {
          error.textContent = "กรุณาระบุพันธุ์";
          detailInputs.riceVariety.setAttribute("aria-invalid", "true");
          detailInputs.riceVariety.focus();
          return;
        }
        if (details && !detailInputs.plantingDate.value) {
          error.textContent = "กรุณาเลือกวันที่ปลูก";
          detailInputs.plantingDate.focus();
          return;
        }
        const ownerError = ownerField?.validate();
        if (ownerError) { error.textContent = ownerError; return; }
        const waterError = waterField?.validate();
        if (waterError) {
          error.textContent = waterError;
          return;
        }
        if (options?.onLocalSave) {
          submitting = true; confirmButton.disabled = true; cancelButton.disabled = true;
          const repairControls = [...modal.querySelectorAll('input,select,textarea,button')].filter(control=>!control.disabled);
          repairControls.forEach(control=>{control.disabled=true;});
          try { await options.onLocalSave(currentDetails()); close(true); }
          catch (reason) { error.textContent = reason?.message || "แก้ไขข้อมูลในเครื่องไม่สำเร็จ"; }
          finally { repairControls.forEach(control=>{control.disabled=false;}); submitting = false; confirmButton.disabled = false; cancelButton.disabled = false; }
          return;
        }
        if (options?.onSubmit) {
          submitting = true;
          confirmButton.disabled = true;
          cancelButton.disabled = true;
          const lockedControls = [...modal.querySelectorAll("input, select, textarea, button")]
            .filter(control => !control.disabled);
          lockedControls.forEach(control => { control.disabled = true; });
          error.classList.add("is-progress");
          error.textContent = "กำลังบันทึกแปลง...";
          let progress;
          try {
            progress = createParcelSaveProgress();
            const result = await options.onSubmit(currentDetails(), (message) => {
              error.textContent = message;
              progress.update(message);
            });
            await progress.finish(result?.needsAttention ? "attention" : result?.partialSuccess ? "partial" : "success",
              result?.message || "บันทึกข้อมูลแปลงและรูปภาพเรียบร้อยแล้ว", result?.saveSummary);
            close(result, "released");
          } catch (submitError) {
            error.classList.remove("is-progress");
            error.textContent = submitError?.message || "บันทึกแปลงไม่สำเร็จ กรุณาลองใหม่";
            if (progress) await progress.finish(submitError?.parcelSaved ? "partial" : "error", error.textContent, submitError?.saveSummary);
            submitting = false;
            lockedControls.forEach(control => { control.disabled = false; });
            confirmButton.disabled = false;
            cancelButton.disabled = false;
            input.focus();
          }
          return;
        }
        close(options?.allowPhotos ? true : value);
      };

      const cancel = async () => {
        if (submitting || cancelling || closed) return;
        cancelling = true;
        try {
          if (options?.onCancel && await options.onCancel(currentDetails()) === false) return;
          close(null, options?.onCancel ? "preserve" : "normal");
        } catch {
          error.textContent = "ไม่สามารถยกเลิกได้ กรุณาลองใหม่";
        } finally {
          cancelling = false;
        }
      };
      cancelButton.addEventListener("click", cancel);
      confirmButton.addEventListener("click", submit);
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          submit();
        }
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          cancel();
        }
      });
      modal.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          cancel();
        } else if (event.key === "Tab") {
          const focusable = [...modal.querySelectorAll("button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)")];
          const first = focusable[0];
          const last = focusable[focusable.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
          } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
          }
        }
      });

      actions.append(confirmButton);
      const header = createElement("header", "parcel-input-modal-header");
      header.append(title, cancelButton);
      modal.appendChild(header);
      if (details) modal.appendChild(details);
      else modal.appendChild(label);
      modal.append(error, actions);
      backdrop.appendChild(modal);
      document.body.appendChild(backdrop);
      unlockViewport = window.MapResize?.lockViewportHeight?.(backdrop, window);
      input.focus();
      input.select();
      if (options?.allowPhotos) {
        // Preview only; failures must not block the form or overwrite a typed name.
        Promise.resolve().then(() => window.MapApi.getParcelNameSuggestion())
          .then((result) => {
            if (!closed && result?.success === true && /^แปลงที่ [1-9][0-9]*$/.test(result.parcelName)) {
              input.placeholder = result.parcelName;
            }
          }).catch(() => {});
      }
    });
  }

  function appendSuitabilityAreaSection(parent, title, data, noCoverageText) {
    const section = createElement("section", "result-section");
    section.appendChild(createElement("h3", null, title));

    const summary = describeSuitabilityCoverage(data, noCoverageText);
    section.appendChild(createElement("p", "result-message", summary.headline));
    if (summary.secondary) {
      section.appendChild(createElement("p", "result-message", summary.secondary));
    }

    if (!summary.items.length) {
      parent.appendChild(section);
      return;
    }

    const list = createElement("dl", "result-list");
    summary.items.forEach((item) => {
      appendField(list, formatSuitabilityClass(item.class, item.label), null, () => {
        return `${formatters.formatAreaRai(item.areaRai)} คิดเป็น ${formatters.formatPercent(item.percentOfParcel)} ของพื้นที่แปลง`;
      });
    });
    appendField(list, "แหล่งข้อมูล", data.sourceName);
    section.appendChild(list);
    parent.appendChild(section);
  }

  function legacyRenderParcelResult(parcelState) {
    const panel = ensureResultPanel();
    setResultPanelTitle(panel, TEXT.parcelResultTitle);
    const content = panel.querySelector("#result-panel-content");
    content.replaceChildren();
    content.scrollTop = 0;

    if (!parcelState) {
      content.appendChild(createElement("p", "result-message", TEXT.notEvaluated));
      openResultPanel(panel);
      return;
    }

    if (parcelState.analysisStatus === "loading") {
      content.appendChild(createElement("p", "result-message", TEXT.parcelLoading));
      openResultPanel(panel);
      return;
    }

    if (parcelState.analysisStatus === "error") {
      content.appendChild(createElement("p", "result-message", TEXT.parcelAnalyzeError));
      if (parcelState.analysisError) {
        content.appendChild(createElement("p", "result-message", parcelState.analysisError));
      }
      openResultPanel(panel);
      return;
    }

    if (parcelState.analysisStatus === "stale") {
      content.appendChild(
        createElement(
          "p",
          "result-message",
          "พื้นที่แปลงมีการแก้ไขขอบเขต กรุณากดวิเคราะห์ใหม่เพื่ออัปเดตผล",
        ),
      );
      openResultPanel(panel);
      return;
    }

    const analysis = parcelState.analysis || {};
    const parcel = analysis.parcel || {};
    const location = analysis.location || {};
    const soilSummary = analysis.soilSummary || {};
    const water = analysis.water || {};

    appendSection(content, "ข้อมูลพื้นที่แปลง", [
      { label: "ชื่อแปลง", value: analysis.name || parcelState.name },
      { label: "เจ้าของแปลง", value: window.MapUserProfile.ownerName(parcelState.savedParcel || parcelState) },
      { label: "การใช้น้ำในแปลง", value: window.MapParcelWater.format(parcelState.savedParcel || parcelState) },
      { label: "พื้นที่ตารางเมตร", value: parcel.areaSquareMeters, formatter: formatters.formatAreaSqm },
      { label: "พื้นที่ไร่", value: parcel.areaRai, formatter: formatters.formatAreaRai },
      { label: "ตำบล", value: location.tambons, formatter: formatters.formatList },
      { label: "อำเภอ", value: location.amphoes, formatter: formatters.formatList },
      { label: "ลุ่มน้ำหลัก", value: location.mainBasins, formatter: formatters.formatList },
      { label: "ลุ่มน้ำย่อย", value: location.subBasins, formatter: formatters.formatList },
    ]);

    appendSuitabilityAreaSection(
      content,
      TEXT.riceSuitabilityTitle,
      analysis.riceLandSuitability,
      TEXT.parcelNoRiceCoverage,
    );
    appendSuitabilityAreaSection(
      content,
      TEXT.maizeSuitabilityTitle,
      analysis.maizeLandSuitability,
      TEXT.parcelNoMaizeCoverage,
    );

    appendSection(
      content,
      "ข้อมูลดิน",
      (soilSummary.items || []).map((item, index) => ({
        label: `ชุดดิน ${index + 1}`,
        value: `${formatters.formatValue(item.soilNameThai)} / ${formatters.formatAreaRai(item.areaRai)} / ${formatters.formatPercent(item.percentOfParcel)}`,
      })),
    );

    appendSection(content, "ข้อมูลน้ำ", [
      { label: "ลำน้ำใกล้ที่สุด", value: water.nearestStream?.streamName },
      { label: "ประเภทลำน้ำ", value: water.nearestStream?.streamType },
      { label: "ระยะห่างลำน้ำ", value: water.nearestStream?.distanceM, formatter: formatters.formatDistance },
      { label: "คลองชลประทานใกล้ที่สุด", value: water.nearestIrrigationCanal?.canalName },
      { label: "ระยะห่างคลอง", value: water.nearestIrrigationCanal?.distanceM, formatter: formatters.formatDistance },
    ]);

    const summarySection = createElement("section", "result-section");
    summarySection.appendChild(createElement("h3", null, TEXT.parcelSummaryTitle));
    summarySection.appendChild(
      createElement(
        "p",
        "result-message",
        describeSuitabilityCoverage(
          analysis.riceLandSuitability,
          TEXT.parcelNoRiceCoverage,
        ).headline,
      ),
    );
    summarySection.appendChild(
      createElement(
        "p",
        "result-message",
        describeSuitabilityCoverage(
          analysis.maizeLandSuitability,
          TEXT.parcelNoMaizeCoverage,
        ).headline,
      ),
    );
    summarySection.appendChild(createElement("p", "result-message", TEXT.parcelSummaryNote));
    content.appendChild(summarySection);

    openResultPanel(panel);
  }

  function createParcelPopupContent(parcelState, options = {}) {
    const analysis = parcelState.analysis || {};
    const parcel = analysis.parcel || {};
    const container = createElement("div", "map-popup");
    const title = createElement("p", "parcel-popup-title", parcelState.name);
    const list = createElement("dl", "popup-list");
    const buttonRow = createElement("div");
    const detailsButton = createElement(
      "button",
      "parcel-popup-details-button",
      "เปิดรายละเอียด",
    );
    detailsButton.type = "button";

    appendField(list, "พื้นที่", parcel.areaSquareMeters, formatters.formatThaiLandArea);
    appendField(list, "เจ้าของแปลง", window.MapUserProfile.ownerName(parcelState));
    appendField(list, "การใช้น้ำในแปลง", window.MapParcelWater.format(parcelState));
    appendField(
      list,
      "ข้าว",
      getParcelPopupSuitabilityText(
        analysis.riceLandSuitability,
        TEXT.parcelNoRiceCoverage,
      ),
    );
    appendField(
      list,
      "ข้าวโพด",
      getParcelPopupSuitabilityText(
        analysis.maizeLandSuitability,
        TEXT.parcelNoMaizeCoverage,
      ),
    );

    if (typeof options.onOpenDetails === "function") {
      detailsButton.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        options.onOpenDetails(parcelState.id);
      });
      detailsButton.addEventListener("keydown", (event) => {
        if (event.key === " " || event.key === "Spacebar") {
          event.preventDefault();
          detailsButton.click();
        }
      });
    }

    buttonRow.appendChild(detailsButton);
    L.DomEvent.disableClickPropagation(container);
    L.DomEvent.disableScrollPropagation(container);
    container.append(title, list, buttonRow);
    return container;
  }

  function createPointCropSummary(title, display) {
    const section = createElement(
      "section",
      `crop-suitability-summary ${display.className}`,
    );
    section.append(
      createElement("h3", "crop-suitability-summary-title", title),
      createElement("div", "crop-suitability-summary-grade", display.grade),
      createElement("p", "crop-suitability-summary-label", display.label),
    );
    return section;
  }

  function createPointCropResultSummary(display) {
    const section = createElement(
      "section",
      `crop-suitability-summary ${display.className}`,
    );
    section.append(
      createElement("div", "crop-suitability-summary-grade", display.grade),
      createElement("p", "crop-suitability-summary-label", display.label),
    );
    return section;
  }

  function renderPointSuitabilitySummaryCard(data) {
    const card = createElement("article", "suitability-summary-card");
    const summaryGrid = createElement("div", "crop-suitability-summary-grid");
    const body = createElement("section", "suitability-card-body");
    const riceDisplay = getPointSuitabilityDisplay(
      data.riceLandSuitability,
      TEXT.pointNoRiceCoverage,
    );
    const maizeDisplay = getPointSuitabilityDisplay(
      data.maizeLandSuitability,
      TEXT.pointNoMaizeCoverage,
    );

    summaryGrid.append(
      createPointCropSummary(TEXT.riceSuitabilityTitle, riceDisplay),
      createPointCropSummary(TEXT.maizeSuitabilityTitle, maizeDisplay),
    );

    appendSummaryGroup(body, TEXT.riceSuitabilityTitle, [
      { label: "แหล่งข้อมูล", value: data.riceLandSuitability?.sourceName },
    ]);

    appendSummaryGroup(body, TEXT.maizeSuitabilityTitle, [
      { label: "แหล่งข้อมูล", value: data.maizeLandSuitability?.sourceName },
    ]);

    appendSummaryGroup(body, "หมายเหตุ", [
      { label: "คำอธิบาย", value: TEXT.riceSuitabilitySource },
    ]);

    card.append(summaryGrid, body);
    return card;
  }

  function createPointCropResultCard(title, suitability, display) {
    const card = createElement("section", "parcel-result-card point-crop-result-card");
    card.appendChild(createElement("h3", "parcel-result-card-title", title));
    const body = createElement("div", "parcel-result-card-body");
    const summary = createPointCropResultSummary(display);

    if (!hasPointSuitabilityData(suitability)) {
      body.appendChild(summary);
      card.appendChild(body);
      return card;
    }

    const details = createElement("dl", "summary-card-list");

    [
      { label: "แหล่งข้อมูล", value: suitability?.sourceName },
      { label: "คำอธิบาย", value: TEXT.riceSuitabilitySource },
    ].forEach((field) => {
      if (field.value !== null && field.value !== undefined && field.value !== "") {
        details.appendChild(createSummaryRow(field.label, field.value));
      }
    });

    body.append(summary, details);
    card.appendChild(body);
    return card;
  }

  function setResultPanelState(messages) {
    const panel = ensureResultPanel();
    setResultPanelTitle(panel, TEXT.pointResultTitle);
    const content = panel.querySelector("#result-panel-content");
    const messageList = Array.isArray(messages) ? messages : [messages];
    content.replaceChildren();
    content.scrollTop = 0;
    messageList.forEach((message) => {
      content.appendChild(createElement("p", "result-message", message));
    });
    openResultPanel(panel);
  }

  function renderResultPanel(data) {
    const panel = ensureResultPanel();
    setResultPanelTitle(panel, TEXT.pointResultTitle);
    const content = panel.querySelector("#result-panel-content");
    const payload = data || {};
    const location = payload.location || {};
    const soil = payload.soil || {};
    const water = payload.water || {};
    const nearestStream = water.nearestStream || {};
    const nearestIrrigationCanal = water.nearestIrrigationCanal || {};
    const clickedPoint = payload.clickedPoint || {};

    content.replaceChildren();
    content.scrollTop = 0;

    if (!payload || payload.found === false) {
      if (payload && payload.found === false) {
        content.appendChild(createElement("p", "result-message", TEXT.noGisData));
        content.appendChild(createElement("p", "result-message", TEXT.phayaoCoverage));
      } else {
        content.appendChild(createElement("p", "result-message", TEXT.notEvaluated));
      }
      const hazardSection = renderHazardHistorySection(payload.hazardHistory);
      if (hazardSection) {
        content.appendChild(hazardSection);
      }
      openResultPanel(panel);
      return;
    }

    appendParcelResultCard(content, "ข้อมูลตำแหน่ง", [
      { label: "จังหวัด", value: location.province },
      { label: "อำเภอ", value: location.amphoe },
      { label: "ตำบล", value: location.tambon },
      { label: "ลุ่มน้ำหลัก", value: location.basin },
      { label: "ลุ่มน้ำย่อย", value: location.subBasin },
      { label: "พิกัด", value: clickedPoint, renderer: createCoordinateMapLink },
    ]);

    content.appendChild(createCombinedSuitabilityCard(payload));

    const hazardSection = renderHazardHistorySection(payload.hazardHistory);
    if (hazardSection) {
      content.appendChild(hazardSection);
    }

    appendParcelResultCard(content, "ข้อมูลดิน", [
      { label: "รหัสชุดดิน", value: soil.seriesNo },
      { label: "ชื่อชุดดิน", value: soil.soilNameThai },
      { label: "การระบายน้ำ", value: soil.drainageDescriptionThai, formatter: formatters.formatDrainage },
      { label: "ความลึกของดิน", value: soil.depthDescriptionThai, formatter: formatters.formatSoilDepth },
      { label: "เนื้อดินชั้นบน", value: soil.surfaceTextureThai },
      { label: "ข้อมูลที่ยังขาด", value: soil.missingFields, formatter: formatters.formatMissingFields },
      { label: "สถานะข้อมูล", value: soil.dataStatus, formatter: formatters.formatStatus },
    ]);

    appendParcelResultCard(content, "ข้อมูลน้ำ", [
      { label: "ลำน้ำใกล้ที่สุด", value: nearestStream.streamName },
      { label: "ประเภทลำน้ำ", value: nearestStream.streamType },
      { label: "ระยะห่างจากลำน้ำ", value: nearestStream.distanceM, formatter: formatters.formatDistance },
      { label: "คลองชลประทานใกล้ที่สุด", value: nearestIrrigationCanal.canalName },
      { label: "ระยะห่างจากคลอง", value: nearestIrrigationCanal.distanceM, formatter: formatters.formatDistance },
    ]);

    content.appendChild(createAgriculturalWeatherCard(payload.weather));

    openResultPanel(panel);
  }

  function getSortedSuitabilityItems(data) {
    if (!data || !Array.isArray(data.classes) || data.classes.length === 0) {
      return [];
    }

    return data.classes
      .slice()
      .sort((left, right) => {
        const percentDiff = (right.percentOfParcel || 0) - (left.percentOfParcel || 0);
        if (percentDiff !== 0) {
          return percentDiff;
        }
        return (right.areaRai || 0) - (left.areaRai || 0);
      });
  }

  function isFullParcelClass(item, items) {
    return items.length === 1 && Number(item?.percentOfParcel) >= 99.995;
  }

  function createSuitabilityBadge(classValue) {
    return createElement(
      "span",
      `parcel-suitability-badge ${suitabilityClasses[classValue] || suitabilityClasses.NO_COVERAGE}`,
      classValue || formatters.EMPTY_TEXT,
    );
  }

  function createParcelCropPrimaryLine(item, percentText) {
    const line = createElement("div", "parcel-crop-result__primary-line");
    line.append(
      createSuitabilityBadge(item.class),
      createElement("span", "parcel-crop-result__primary-label", item.label || item.class),
    );

    if (percentText) {
      line.appendChild(createElement("span", "parcel-crop-result__primary-percent", `· ${percentText}`));
    }

    return line;
  }

  function createParcelCropSection(title, data, noCoverageText) {
    const section = createElement("section", "parcel-crop-result");
    const items = getSortedSuitabilityItems(data);
    section.appendChild(createElement("h3", "parcel-crop-result__title", title));

    if (!items.length) {
      section.appendChild(createPointCropResultSummary({
        grade: "ไม่มีข้อมูล",
        label: noCoverageText,
        className: suitabilityClasses.NO_COVERAGE,
      }));
      return section;
    }

    const primary = items[0];
    const fullParcel = isFullParcelClass(primary, items);
    const primaryWrap = createElement("div", "parcel-crop-result__primary");

    if (items.length > 1) {
      primaryWrap.appendChild(
        createElement("p", "parcel-crop-result__summary-label", "พื้นที่ส่วนใหญ่อยู่ในระดับ"),
      );
      primaryWrap.appendChild(
        createParcelCropPrimaryLine(primary, formatters.formatPercent(primary.percentOfParcel)),
      );
    } else {
      primaryWrap.appendChild(createParcelCropPrimaryLine(primary, null));
      primaryWrap.appendChild(
        createElement(
          "p",
          "parcel-crop-result__primary-metrics",
          formatters.formatAreaPercentLine(primary.areaRai, primary.percentOfParcel, {
            includeParcelSuffix: fullParcel,
          }),
        ),
      );
    }

    section.appendChild(primaryWrap);

    if (items.length > 1) {
      const distribution = createElement("div", "parcel-crop-result__distribution");
      distribution.appendChild(
        createElement("p", "parcel-crop-result__distribution-title", "สัดส่วนพื้นที่"),
      );
      const list = createElement("div", "parcel-crop-result__distribution-list");
      items.forEach((item) => {
        const row = createElement("div", "parcel-crop-result__distribution-item");
        row.append(
          createElement(
            "span",
            "parcel-crop-result__distribution-class",
            `${item.class} — ${item.label || item.class}`,
          ),
          createElement(
            "span",
            "parcel-crop-result__distribution-metrics",
            formatters.formatAreaPercentLine(item.areaRai, item.percentOfParcel),
          ),
        );
        list.appendChild(row);
      });
      distribution.appendChild(list);
      section.appendChild(distribution);
    }

    return section;
  }

  function collectSuitabilitySources(items) {
    const map = new Map();
    items.forEach((item) => {
      const sourceName = formatters.formatValue(item?.sourceName);
      if (sourceName === formatters.EMPTY_TEXT) {
        return;
      }

      if (!map.has(sourceName)) {
        map.set(sourceName, []);
      }
      map.get(sourceName).push(item.title);
    });
    return [...map.entries()];
  }

  function createSuitabilitySourceLine(items) {
    const sourceEntries = collectSuitabilitySources(items);
    if (!sourceEntries.length) {
      return null;
    }

    const container = createElement("div", "parcel-suitability-source");
    const texts = sourceEntries.map(([sourceName, titles]) => {
      if (sourceEntries.length === 1) {
        return sourceName;
      }
      return `${titles.join(", ")}: ${sourceName}`;
    });
    container.textContent = `แหล่งข้อมูลความเหมาะสมของที่ดิน: ${texts.join(" | ")}`;
    return container;
  }

  function createCombinedSuitabilityCard(data, isParcel = false) {
    const card = createElement("section", "parcel-result-card combined-suitability-card");
    card.appendChild(createElement("h3", "parcel-result-card-title", "ความเหมาะสมของที่ดิน"));
    const body = createElement("div", "parcel-result-card-body");
    const sources = [];
    [
      { name: "ข้าว", suitability: data.riceLandSuitability,
        noCoverage: isParcel ? TEXT.parcelNoRiceCoverage : TEXT.pointNoRiceCoverage },
      { name: "ข้าวโพด", suitability: data.maizeLandSuitability,
        noCoverage: isParcel ? TEXT.parcelNoMaizeCoverage : TEXT.pointNoMaizeCoverage },
    ].forEach(({ name, suitability, noCoverage }) => {
      const crop = createElement("section", "combined-suitability-crop");
      crop.setAttribute("aria-label", name);
      const line = createElement("div", "combined-suitability-line");
      line.appendChild(createElement("h4", "combined-suitability-name", name));
      const items = isParcel ? getSortedSuitabilityItems(suitability) : [];
      const primary = isParcel ? items[0] : hasPointSuitabilityData(suitability) ? suitability : null;
      if (!primary) {
        line.appendChild(createElement("span", "combined-suitability-unavailable", "ไม่มีข้อมูล"));
        crop.append(line, createElement("p", "combined-suitability-note", noCoverage));
        body.appendChild(crop);
        return;
      }
      line.append(createSuitabilityBadge(primary.class), createElement("span", "combined-suitability-label",
        primary.label || suitabilityLabels[primary.class] || primary.class));
      crop.appendChild(line);
      sources.push({ title: name, sourceName: suitability.sourceName });
      if (isParcel) {
        crop.appendChild(createElement("p", "combined-suitability-metrics",
          formatters.formatAreaPercentLine(primary.areaRai, primary.percentOfParcel, {
            includeParcelSuffix: isFullParcelClass(primary, items),
          })));
        if (items.length > 1) {
          crop.appendChild(createElement("p", "combined-suitability-note", "ระดับที่มีพื้นที่มากที่สุดในแปลง"));
          const distribution = createElement("details", "combined-suitability-distribution");
          distribution.appendChild(createElement("summary", null, "ดูสัดส่วนพื้นที่"));
          const list = createElement("div", "parcel-crop-result__distribution-list");
          items.forEach((item) => {
            const row = createElement("div", "parcel-crop-result__distribution-item");
            row.append(
              createElement("span", "parcel-crop-result__distribution-class", `${item.class} — ${item.label || item.class}`),
              createElement("span", "parcel-crop-result__distribution-metrics",
                formatters.formatAreaPercentLine(item.areaRai, item.percentOfParcel)),
            );
            list.appendChild(row);
          });
          distribution.appendChild(list);
          crop.appendChild(distribution);
        }
      }
      body.appendChild(crop);
    });
    const sourceEntries = collectSuitabilitySources(sources);
    if (sourceEntries.length) {
      const attribution = createElement("dl", "combined-suitability-attribution");
      const sourceText = sourceEntries.map(([source, crops]) => sourceEntries.length === 1
        ? source : `${crops.join(", ")}: ${source}`).join(" · ");
      attribution.append(
        createElement("dt", null, "แหล่งข้อมูล"), createElement("dd", null, sourceText),
        createElement("dt", null, "คำอธิบาย"), createElement("dd", null,
          sourceEntries.length === 1 && sourceEntries[0][0] === "กรมพัฒนาที่ดิน"
            ? TEXT.riceSuitabilitySource : "ผลจากชั้นข้อมูลความเหมาะสมของที่ดินตามแหล่งข้อมูลที่ระบุ"),
      );
      body.appendChild(attribution);
    }
    card.appendChild(body);
    return card;
  }

  function getParcelPopupSuitabilityText(data, noCoverageText) {
    const items = getSortedSuitabilityItems(data);
    if (!items.length) {
      return noCoverageText;
    }

    const primary = items[0];
    const percentText = formatters.formatPercent(primary.percentOfParcel);
    if (items.length > 1) {
      return `พื้นที่ส่วนใหญ่อยู่ในระดับ ${primary.class} (${percentText})`;
    }

    return `${primary.class} — ${primary.label || primary.class} (${percentText})`;
  }

  function formatParcelHazardPeriod(startYear, endYear) {
    const start = Number(startYear);
    const end = Number(endYear);
    if (!Number.isInteger(start) || !Number.isInteger(end)) {
      return TEXT.empty;
    }
    return `${start}–${end}`;
  }

  function normalizeParcelHazardYears(years) {
    if (!Array.isArray(years)) {
      return [];
    }

    return [...new Set(
      years
        .map((year) => Number(year))
        .filter((year) => Number.isInteger(year)),
    )].sort((left, right) => left - right);
  }

  function formatParcelHazardYears(years) {
    const normalized = normalizeParcelHazardYears(years);
    return normalized.length ? normalized.join(", ") : TEXT.empty;
  }

  function formatParcelHazardPercent(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) {
      return TEXT.empty;
    }
    const clamped = Math.min(Math.max(number, 0), 100);
    return formatters.formatPercent(Object.is(clamped, -0) ? 0 : clamped);
  }

  function createHazardDetailList(fields) {
    const list = createElement("dl", "summary-card-list");
    fields.forEach((field) => {
      if (field.value === null || field.value === undefined || field.value === "") {
        return;
      }
      list.appendChild(createSummaryRow(field.label, field.value, field.formatter));
    });
    return list;
  }

  function appendParcelResultCard(parent, title, fields) {
    const card = createElement("section", "parcel-result-card");
    card.append(createElement("h3", "parcel-result-card-title", title));
    const body = createElement("div", "parcel-result-card-body");
    const list = createElement("dl", "result-list");
    fields.forEach((field) => appendField(list, field.label, field.value, field.formatter, field.renderer));
    if (fields.length) {
      body.appendChild(list);
    } else {
      body.appendChild(createElement("p", "result-message", TEXT.empty));
    }
    card.appendChild(body);
    parent.appendChild(card);
    return card;
  }

  function createParcelFloodHazardCard(flood) {
    const card = createElement("section", "summary-card-group parcel-hazard-subcard parcel-hazard-subcard--flood");
    card.appendChild(createElement("h4", null, "พื้นที่น้ำท่วมซ้ำซาก (10 ปีล่าสุด)"));

    const periodText = formatParcelHazardPeriod(flood?.startYear, flood?.endYear);
    const years = normalizeParcelHazardYears(flood?.yearsDetected);

    if (flood?.found) {
      card.appendChild(createHazardDetailList([
        { label: "ช่วงข้อมูล", value: periodText },
        { label: "จำนวนปีที่พบ", value: `${Number(flood.frequency) || years.length} ปี` },
        { label: "ปีที่พบ", value: formatParcelHazardYears(years) },
        { label: "พื้นที่ทับซ้อน", value: flood.affectedAreaRai, formatter: formatters.formatAreaRai },
        {
          label: "คิดเป็น",
          value: `${formatParcelHazardPercent(flood.affectedPercent)} ของพื้นที่แปลง`,
        },
        { label: "แหล่งข้อมูล", value: flood.source || "GISTDA" },
      ]));
      return card;
    }

    card.appendChild(
      createElement(
        "p",
        "result-message",
        periodText === TEXT.empty
          ? "ไม่พบพื้นที่น้ำท่วมซ้ำซากในชุดข้อมูล"
          : `ไม่พบพื้นที่น้ำท่วมซ้ำซากในชุดข้อมูลช่วง ${periodText}`,
      ),
    );
    card.appendChild(createHazardDetailList([
      { label: "แหล่งข้อมูล", value: flood?.source || "GISTDA" },
    ]));
    return card;
  }

  function createParcelDroughtHazardCard(drought) {
    const card = createElement("section", "summary-card-group parcel-hazard-subcard parcel-hazard-subcard--drought");
    card.appendChild(createElement("h4", null, "ประวัติภัยแล้งซ้ำซากระดับตำบล"));

    const tambons = Array.isArray(drought?.tambons) ? drought.tambons : [];
    if (!tambons.length) {
      card.appendChild(
        createElement("p", "result-message", "ไม่พบข้อมูลประวัติภัยแล้งของตำบลนี้ในชุดข้อมูล"),
      );
      return card;
    }

    tambons.forEach((tambon, index) => {
      const group = createElement("div", "summary-card-list parcel-hazard-tambon");
      const years = normalizeParcelHazardYears(tambon.yearsDetected);
      group.appendChild(createElement("h5", null, `ตำบลที่ ${index + 1}`));
      group.appendChild(createHazardDetailList([
        { label: "ตำบล", value: tambon.tambon },
        { label: "อำเภอ", value: tambon.district },
        { label: "ช่วงข้อมูล", value: formatParcelHazardPeriod(tambon.startYear, tambon.endYear) },
        { label: "จำนวนปีที่พบ", value: `${years.length} ปี` },
        { label: "ปีที่พบ", value: years.length ? formatParcelHazardYears(years) : "ไม่พบข้อมูลประวัติภัยแล้งของตำบลนี้ในชุดข้อมูล" },
        { label: "แหล่งข้อมูล", value: tambon.source || drought.source || "GISTDA" },
      ]));
      card.appendChild(group);
    });

    return card;
  }

  function renderParcelHistoricalHazardsSection(historicalHazards) {
    if (!historicalHazards) {
      return null;
    }

    const section = createElement("section", "parcel-result-card parcel-hazard-history-section");
    const body = createElement("div", "parcel-result-card-body parcel-hazard-card-body");
    section.appendChild(createElement("h3", "parcel-result-card-title", "ประวัติภัยของพื้นที่แปลง"));
    body.append(
      createParcelFloodHazardCard(historicalHazards.floodRecurrence || null),
      createParcelDroughtHazardCard(historicalHazards.droughtRecurrence || null),
    );
    section.appendChild(body);
    return section;
  }

  let photoViewer = null;

  function openParcelPhotoViewer(src, alt) {
    if (!photoViewer) {
      const overlay = createElement("div", "parcel-photo-viewer");
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.setAttribute("aria-label", "รูปภาพแปลงขนาดเต็ม");
      const image = document.createElement("img");
      const close = createElement("button", "parcel-photo-viewer-close");
      close.type = "button";
      close.setAttribute("aria-label", "ปิดรูปภาพ");
      close.appendChild(uiIcons.create("close"));
      overlay.append(image, close);
      overlay.addEventListener("click", (event) => {
        if (event.target === overlay) closeParcelPhotoViewer();
      });
      image.addEventListener("click", (event) => event.stopPropagation());
      close.addEventListener("click", closeParcelPhotoViewer);
      window.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !overlay.hidden) closeParcelPhotoViewer();
      });
      document.body.appendChild(overlay);
      photoViewer = { overlay, image, close, previousOverflow: "", previousFocus: null };
    }
    photoViewer.previousFocus = document.activeElement;
    photoViewer.previousOverflow = document.body.style.overflow;
    photoViewer.image.src = src;
    photoViewer.image.alt = alt;
    photoViewer.overlay.hidden = false;
    document.body.style.overflow = "hidden";
    photoViewer.close.focus();
  }

  function confirmAction({ title, message, continueText, confirmText, destructive = false }) {
    return new Promise((resolve) => {
      const previousFocus = document.activeElement;
      const backdrop = createElement("div", "parcel-modal-backdrop");
      const modal = createElement("div", "parcel-modal parcel-confirm-modal");
      const heading = createElement("h3", null, title);
      const description = createElement("p", "parcel-confirm-message", message);
      const actions = createElement("div", "parcel-modal-actions");
      const keep = createElement("button", "panel-button secondary", continueText);
      const proceed = createElement("button", `panel-button parcel-confirm-destructive${destructive ? " danger" : ""}`, confirmText);
      const id = `parcel-confirm-${Date.now()}`;
      heading.id = `${id}-title`;
      description.id = `${id}-description`;
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-labelledby", heading.id);
      modal.setAttribute("aria-describedby", description.id);
      keep.type = "button";
      proceed.type = "button";
      let closed = false;
      let unlockViewport = null;
      const finish = (confirmed) => {
        if (closed) return;
        closed = true;
        unlockViewport?.();
        backdrop.remove();
        previousFocus?.focus?.();
        resolve(confirmed);
      };
      keep.addEventListener("click", () => finish(false));
      proceed.addEventListener("click", () => finish(true));
      modal.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          finish(false);
        } else if (event.key === "Tab") {
          if (event.shiftKey && document.activeElement === keep) {
            event.preventDefault();
            proceed.focus();
          } else if (!event.shiftKey && document.activeElement === proceed) {
            event.preventDefault();
            keep.focus();
          }
        }
      });
      actions.append(keep, proceed);
      modal.append(heading, description, actions);
      backdrop.appendChild(modal);
      document.body.appendChild(backdrop);
      unlockViewport = window.MapResize?.lockViewportHeight?.(backdrop, window);
      keep.focus();
    });
  }

  function closeParcelPhotoViewer() {
    if (!photoViewer || photoViewer.overlay.hidden) return;
    photoViewer.overlay.hidden = true;
    photoViewer.image.removeAttribute("src");
    document.body.style.overflow = photoViewer.previousOverflow;
    photoViewer.previousFocus?.focus?.();
  }

  function createParcelPhotoSection(photos, options = {}) {
    const section = createElement("section", "parcel-result-card parcel-photo-section");
    if (options.parcelId) section.dataset.parcelId = options.parcelId;
    section.appendChild(createElement("h3", "parcel-result-card-title", "รูปภาพแปลง"));
    function loadingTile() {
      const tile = createElement("div", "parcel-photo-item parcel-photo-loading");
      tile.setAttribute("role", "status");
      tile.setAttribute("aria-label", "กำลังโหลดรูปภาพ");
      const spinner = createElement("span", "parcel-photo-spinner");
      spinner.setAttribute("aria-hidden", "true");
      tile.appendChild(spinner);
      return tile;
    }
    if (options.loading) {
      const strip = createElement("div", "parcel-photo-strip");
      strip.appendChild(loadingTile());
      section.appendChild(strip);
      return section;
    }
    if (!Array.isArray(photos) || photos.length === 0) {
      section.appendChild(createElement("p", "parcel-photo-empty", "ยังไม่มีรูปภาพแปลง"));
      return section;
    }
    const strip = createElement("div", "parcel-photo-strip");
    photos.forEach((photo, index) => {
      if (photo.loading) {
        strip.appendChild(loadingTile());
        return;
      }
      if (photo.loadError) {
        strip.appendChild(createElement("p", "parcel-photo-load-error", `โหลดรูปภาพ ${index + 1} ไม่สำเร็จ`));
        return;
      }
      if (!photo.previewUrl) {
        strip.appendChild(createElement("p", "parcel-photo-load-error", `โหลดรูปภาพ ${index + 1} ไม่สำเร็จ`));
        return;
      }
      const open = createElement("button", "parcel-photo-item parcel-photo-open");
      open.type = "button";
      open.disabled = true;
      open.setAttribute("aria-label", `ขยายรูปภาพแปลง ${index + 1}`);
      const image = document.createElement("img");
      image.alt = `รูปภาพแปลง ${index + 1}`;
      image.loading = "lazy";
      image.decoding = "async";
      image.addEventListener("load", () => { open.disabled = false; });
      image.addEventListener("error", () => {
        open.replaceWith(createElement("p", "parcel-photo-load-error", `โหลดรูปภาพ ${index + 1} ไม่สำเร็จ`));
      });
      open.addEventListener("click", () => openParcelPhotoViewer(image.src, image.alt));
      open.appendChild(image);
      image.src = photo.previewUrl;
      strip.appendChild(open);
    });
    section.appendChild(strip);
    return section;
  }

  function renderParcelResult(parcelState) {
    const panel = ensureResultPanel();
    setResultPanelTitle(panel, TEXT.parcelResultTitle);
    if (parcelState?.savedParcel) showSavedParcelAction(panel, parcelState.savedParcel);
    const content = panel.querySelector("#result-panel-content");
    content.replaceChildren();
    content.scrollTop = 0;

    if (!parcelState) {
      content.appendChild(createElement("p", "result-message", TEXT.notEvaluated));
      openResultPanel(panel);
      return;
    }

    if (parcelState.analysisStatus === "loading") {
      content.appendChild(createElement("p", "result-message", TEXT.parcelLoading));
      openResultPanel(panel);
      return;
    }

    if (parcelState.analysisStatus === "error") {
      content.appendChild(createElement("p", "result-message", TEXT.parcelAnalyzeError));
      if (parcelState.analysisError) {
        content.appendChild(createElement("p", "result-message", parcelState.analysisError));
      }
      openResultPanel(panel);
      return;
    }

    if (parcelState.analysisStatus === "stale") {
      content.appendChild(
        createElement(
          "p",
          "result-message",
          "พื้นที่แปลงมีการแก้ไขขอบเขต กรุณากดวิเคราะห์ใหม่เพื่ออัปเดตผล",
        ),
      );
      openResultPanel(panel);
      return;
    }

    const analysis = parcelState.analysis || {};
    const parcel = analysis.parcel || {};
    const location = analysis.location || {};
    const soilSummary = analysis.soilSummary || {};
    const water = analysis.water || {};

    appendParcelResultCard(content, "ข้อมูลพื้นที่แปลง", [
      { label: "ชื่อแปลง", value: analysis.name || parcelState.name },
      { label: "เจ้าของแปลง", value: window.MapUserProfile.ownerName(parcelState.savedParcel || parcelState) },
      { label: "การใช้น้ำในแปลง", value: window.MapParcelWater.format(parcelState.savedParcel || parcelState) },
      { label: "พื้นที่", value: parcel.areaSquareMeters, formatter: formatters.formatThaiLandArea },
      { label: "พื้นที่ตารางเมตร", value: parcel.areaSquareMeters, formatter: formatters.formatAreaSqm },
      { label: "พิกัดแปลง", value: analysis.representativePoint, renderer: createCoordinateMapLink },
      { label: "ตำบล", value: location.tambons, formatter: formatters.formatList },
      { label: "อำเภอ", value: location.amphoes, formatter: formatters.formatList },
      { label: "ลุ่มน้ำหลัก", value: location.mainBasins, formatter: formatters.formatList },
      { label: "ลุ่มน้ำย่อย", value: location.subBasins, formatter: formatters.formatList },
    ]);

    content.appendChild(createParcelPhotoSection(parcelState.photos, {
      loading: parcelState.photosLoading, parcelId: parcelState.id,
    }));

    content.appendChild(createCombinedSuitabilityCard(analysis, true));

    const parcelHazardSection = renderParcelHistoricalHazardsSection(analysis.historicalHazards);
    if (parcelHazardSection) {
      content.appendChild(parcelHazardSection);
    }

    appendParcelResultCard(
      content,
      "ข้อมูลดิน",
      (soilSummary.items || []).map((item, index) => ({
        label: `ชุดดิน ${index + 1}`,
        value: `${formatters.formatValue(item.soilNameThai)} / ${formatters.formatAreaRai(item.areaRai)} / ${formatters.formatPercent(item.percentOfParcel)}`,
      })),
    );

    appendParcelResultCard(content, "ข้อมูลน้ำ", [
      { label: "ลำน้ำใกล้ที่สุด", value: water.nearestStream?.streamName },
      { label: "ประเภทลำน้ำ", value: water.nearestStream?.streamType },
      { label: "ระยะห่างลำน้ำ", value: water.nearestStream?.distanceM, formatter: formatters.formatDistance },
      { label: "คลองชลประทานใกล้ที่สุด", value: water.nearestIrrigationCanal?.canalName },
      { label: "ระยะห่างคลอง", value: water.nearestIrrigationCanal?.distanceM, formatter: formatters.formatDistance },
    ]);

    content.appendChild(createAgriculturalWeatherCard(analysis.weather));

    openResultPanel(panel);
  }

  function renderSavedParcelDetail(parcel, message) {
    const panel = ensureResultPanel();
    setResultPanelTitle(panel, "ข้อมูลแปลงที่บันทึกไว้");
    const content = panel.querySelector("#result-panel-content");
    content.replaceChildren();
    content.scrollTop = 0;

    if (message) {
      content.appendChild(createElement("p", "result-message", message));
    }

    appendParcelResultCard(content, "ข้อมูลเจ้าของแปลง", [
      { label: "เจ้าของแปลง", value: window.MapUserProfile.ownerName(parcel || {}) },
    ]);
    appendParcelResultCard(content, "ข้อมูลแปลงและการเพาะปลูก", [
      { label: "ชื่อแปลง", value: parcel?.parcelName || parcel?.parcelCode },
      { label: "รหัสแปลง", value: parcel?.parcelCode },
      { label: "ชนิดพืช", value: parcel?.cropType, formatter: formatters.getCropTypeLabel },
      { label: "พันธุ์", value: parcel?.riceVariety },
      { label: "วันที่ปลูก", value: parcel?.plantingDate, formatter: formatters.formatThaiDateOnly },
    ]);
    appendParcelResultCard(content, "พื้นที่และการใช้น้ำ", [
      { label: "พื้นที่", value: parcel?.areaSqm, renderer: (value) => {
        const display = createElement("div", "parcel-area-display");
        display.appendChild(createElement("span", null, formatters.formatThaiLandArea(value)));
        if (parcel?.areaRai != null && Number.isFinite(Number(parcel.areaRai))) {
          display.appendChild(createElement("small", "parcel-area-secondary", `(${formatters.formatAreaRai(parcel.areaRai)})`));
        }
        return display;
      } },
      { label: "พิกัดแปลง", value: parcel?.representativePoint,
        renderer: (point) => createCoordinateMapLink(point, parcel?.parcelName) },
      { label: "การใช้น้ำในแปลง", value: parcel || {}, renderer: (value) =>
        createElement("span", "parcel-water-values", window.MapParcelWater.format(value)) },
    ]);
    appendParcelResultCard(content, "ข้อมูลการบันทึก", [
      { label: "หมายเหตุ", value: parcel?.note },
      { label: "วันที่สร้าง", value: parcel?.createdAt, formatter: formatters.formatThaiDateTime },
      { label: "อัปเดตล่าสุด", value: parcel?.updatedAt, formatter: formatters.formatThaiDateTime },
    ]);

    content.appendChild(createParcelPhotoSection(parcel?.photos, {
      loading: parcel?.photosLoading, parcelId: parcel?.id,
    }));

    if (parcel?.id && !message) {
      showSavedParcelAction(panel, parcel);
      const detailsButton = createElement("button", "panel-button", "เปิดรายละเอียด");
      detailsButton.id = "saved-parcel-open-details";
      detailsButton.type = "button";
      uiIcons.setActionLabel(detailsButton, "เปิดรายละเอียด");
      detailsButton.addEventListener("click", () => savedParcelPanelActions.onDetails?.(parcel));
      content.appendChild(detailsButton);
    }

    openResultPanel(panel);
  }

  function updateSavedParcelPhotos(parcelId, photos) {
    const panel = document.getElementById("result-panel");
    const section = panel?.querySelector(".parcel-photo-section");
    if (!panel || panel.hidden || section?.dataset.parcelId !== parcelId) return;
    section.replaceWith(createParcelPhotoSection(photos, { parcelId }));
  }

  function addParcelDrawControl(map, handlers) {
    const ParcelDrawControl = L.Control.extend({
      options: {
        position: "topleft",
      },
      onAdd() {
        const container = createElement("div", "parcel-draw-control leaflet-bar");
        const menuToggle = createElement("button", "parcel-menu-toggle", "แปลง ▾");
        const renderMenuToggle = (expanded) => {
          uiIcons.setLabel(menuToggle, "table-cells-large", "แปลง");
          const chevron = uiIcons.create(expanded ? "chevron-up" : "chevron-down", { className: "parcel-menu-chevron" });
          menuToggle.appendChild(chevron);
        };
        renderMenuToggle(false);
        menuToggle.type = "button";
        menuToggle.setAttribute("aria-expanded", "false");
        menuToggle.setAttribute("aria-controls", "parcel-draw-menu");
        const parcelMenu = createElement("div", "parcel-draw-menu");
        parcelMenu.id = "parcel-draw-menu";
        parcelMenu.hidden = true;
        parcelMenu.setAttribute("role", "group");
        parcelMenu.setAttribute("aria-label", "เมนูแปลง");
        const closeParcelMenu = () => {
          parcelMenu.hidden = true;
          menuToggle.setAttribute("aria-expanded", "false");
          renderMenuToggle(false);
        };
        menuToggle.addEventListener("click", () => {
          if (!parcelMenu.hidden) return closeParcelMenu();
          parcelMenu.hidden = false;
          menuToggle.setAttribute("aria-expanded", "true");
          renderMenuToggle(true);
        });
        document.addEventListener("pointerdown", (event) => {
          if (!parcelMenu.hidden && !container.contains(event.target)) closeParcelMenu();
        }, true);
        container.addEventListener("keydown", (event) => {
          if (event.key === "Escape" && !parcelMenu.hidden) {
            closeParcelMenu();
            menuToggle.focus();
            event.stopPropagation();
          }
        });
        const drawButton = createElement("button", "panel-button parcel-draw-button", TEXT.drawParcel);
        uiIcons.setActionLabel(drawButton, TEXT.drawParcel);
        drawButton.type = "button";
        drawButton.setAttribute("aria-pressed", "false");
        const saveButton = createElement("button", "panel-button", TEXT.saveEdit);
        uiIcons.setActionLabel(saveButton, TEXT.saveEdit);
        saveButton.type = "button";
        saveButton.hidden = true;
        const cancelButton = createElement("button", "panel-button secondary", TEXT.cancelEdit);
        uiIcons.setActionLabel(cancelButton, TEXT.cancelEdit);
        cancelButton.type = "button";
        cancelButton.hidden = true;
        const savedParcelButton = createElement(
          "button",
          "panel-button secondary saved-parcels-control-button",
          "แปลงของฉัน",
        );
        uiIcons.setActionLabel(savedParcelButton, "แปลงของฉัน");
        savedParcelButton.id = "saved-parcels-control-button";
        savedParcelButton.type = "button";
        savedParcelButton.hidden = true;
        savedParcelButton.setAttribute("aria-controls", "my-parcels-sheet");
        savedParcelButton.setAttribute("aria-label", "เปิดรายการแปลงที่บันทึกไว้");
        savedParcelButton.title = "เปิดรายการแปลงที่บันทึกไว้";

        const temporaryParcelButton = createElement(
          "button",
          "mobile-temporary-parcels-button",
          "แปลงชั่วคราว",
        );
        uiIcons.setActionLabel(temporaryParcelButton, "แปลงชั่วคราว");
        temporaryParcelButton.id = "mobile-temporary-parcels-button";
        temporaryParcelButton.type = "button";
        temporaryParcelButton.hidden = true;
        temporaryParcelButton.setAttribute("aria-controls", "temporary-parcel-panel");
        temporaryParcelButton.setAttribute("aria-expanded", "false");
        temporaryParcelButton.setAttribute("aria-label", "เปิดรายการแปลงชั่วคราวที่ยังไม่ได้บันทึก");
        temporaryParcelButton.title = "เปิดรายการแปลงชั่วคราวที่ยังไม่ได้บันทึก";

        const parcelPanel = createElement("aside", "temporary-parcel-panel");
        parcelPanel.id = "temporary-parcel-panel";
        parcelPanel.hidden = true;
        parcelPanel.setAttribute("aria-label", "พื้นที่แปลง");
        const parcelHeader = createElement("div", "temporary-parcel-panel-header");
        parcelHeader.appendChild(createElement("h2", null, "พื้นที่แปลง"));
        const closeButton = createElement("button", "panel-close panel-icon-action panel-close-icon");
        closeButton.type = "button";
        setCloseIcon(closeButton, "ปิดแผงพื้นที่แปลง");
        parcelHeader.appendChild(closeButton);
        const parcelList = createElement("div", "parcel-list temporary-parcel-panel-list");
        parcelList.id = "temporary-parcel-list";
        parcelList.appendChild(createElement("p", "parcel-empty", TEXT.empty));
        const parcelNote = createElement(
          "p",
          "parcel-note",
          "รีเฟรชหรือปิดหน้าเว็บ พื้นที่แปลงชั่วคราวจะหายทั้งหมด",
        );
        parcelPanel.append(parcelHeader, parcelList, parcelNote);

        const desktopDrawTools = createElement("div", "desktop-parcel-draw-tools");
        desktopDrawTools.hidden = true;
        desktopDrawTools.setAttribute("role", "group");
        desktopDrawTools.setAttribute("aria-label", "เครื่องมือวาดแปลงบนคอมพิวเตอร์");
        const desktopDrawCancel = createElement("button", "panel-button secondary desktop-parcel-draw-cancel");
        desktopDrawCancel.type = "button";
        uiIcons.setLabel(desktopDrawCancel, "close", "ยกเลิกการวาด");
        desktopDrawCancel.addEventListener("click", () => (handlers.onCancelDraw || handlers.onDraw)?.());
        desktopDrawTools.append(desktopDrawCancel, createElement("p", "desktop-parcel-draw-instruction",
          "คลิกเพิ่มอย่างน้อย 4 จุด แล้วคลิกจุดแรกเพื่อปิดแปลง"));

        const mobileDrawHud = createElement("div", "mobile-parcel-draw-hud");
        mobileDrawHud.id = "mobile-parcel-draw-hud";
        mobileDrawHud.hidden = true;
        mobileDrawHud.setAttribute("aria-label", "เครื่องมือกำหนดขอบเขตแปลง");

        const mobileDrawHint = createElement(
          "p",
          "mobile-parcel-draw-hint",
          "เลื่อนแผนที่ให้เป้าตรงขอบแปลง · ยังไม่มีจุด",
        );
        mobileDrawHint.setAttribute("aria-live", "polite");
        const mobileDrawReticle = createElement("div", "mobile-parcel-draw-reticle");
        mobileDrawReticle.setAttribute("aria-hidden", "true");
        const mobileDrawDistance = createElement("p", "mobile-parcel-draw-distance");
        mobileDrawDistance.hidden = true;
        const mobileDrawHelpButton = createElement("button", "mobile-parcel-draw-help", "?");
        mobileDrawHelpButton.type = "button";
        mobileDrawHelpButton.setAttribute("aria-label", "วิธีวาดแปลง");
        const mobileDrawHelp = createElement("dialog", "parcel-draw-help-dialog");
        mobileDrawHelp.setAttribute("aria-labelledby", "parcel-draw-help-title");
        const helpTitle = createElement("h2", null, "วิธีวาดแปลง");
        helpTitle.id = "parcel-draw-help-title";
        const helpSteps = createElement("ol");
        ["เลื่อนแผนที่ให้เป้ากลางจอตรงมุมแปลง แล้วกดเพิ่มจุด",
          "เพิ่มตามขอบแปลงอย่างน้อย 4 จุดไม่ซ้ำ กดย้อนจุดเพื่อแก้จุดล่าสุดได้",
          "ดูพื้นที่ด้านบน ระยะตามขอบ และระยะจากจุดล่าสุดถึงเป้า",
          "กดปักหมุดเพื่อวางหมุดพร้อมละติจูด–ลองจิจูดที่เป้าขณะนั้น หมุดจะค้างที่เดิม กดซ้ำเพื่อซ่อน",
          "เลื่อนใกล้จุดแรกแล้วปล่อยนิ้วเพื่อช่วยจับจุดได้ เมื่อมีอย่างน้อย 4 จุดไม่ซ้ำจึงกดเสร็จสิ้นได้",
          "หลังจบการวาดจะมีหมุดพิกัดตัวแทนแปลง จากนั้นกรอกรายละเอียดและวิเคราะห์ตามขั้นตอนเดิม",
        ].forEach((text) => helpSteps.appendChild(createElement("li", null, text)));
        const helpClose = createElement("button", "panel-button", "วาดต่อ");
        helpClose.type = "button";
        helpClose.addEventListener("click", () => mobileDrawHelp.close());
        mobileDrawHelp.append(helpTitle, helpSteps, helpClose);
        mobileDrawHelpButton.addEventListener("click", () => mobileDrawHelp.showModal());
        mobileDrawHelp.addEventListener("keydown", (event) => {
          if (event.key === "Escape") event.stopPropagation();
        });
        const mobileDrawCoordinateButton = createElement("button", "mobile-parcel-draw-coordinate");
        mobileDrawCoordinateButton.appendChild(uiIcons.create("location-dot"));
        mobileDrawCoordinateButton.title = "ปักหมุด / ซ่อนหมุด";
        mobileDrawCoordinateButton.type = "button";
        mobileDrawCoordinateButton.setAttribute("aria-pressed", "false");
        mobileDrawCoordinateButton.setAttribute("aria-label", "ปักหมุดพิกัด ณ ตำแหน่งเป้า หรือซ่อนหมุดเดิม");
        mobileDrawCoordinateButton.addEventListener("click", () => handlers.onToggleDrawingCoordinate?.());

        const mobileDrawCancelButton = createElement(
          "button",
          "mobile-parcel-draw-cancel",
          "ยกเลิกการวาด",
        );
        uiIcons.setLabel(mobileDrawCancelButton, "cancel", "ยกเลิก");
        mobileDrawCancelButton.setAttribute("aria-label", "ยกเลิกการวาด");
        mobileDrawCancelButton.type = "button";

        const mobileDrawActions = createElement("div", "mobile-parcel-draw-actions");
        const mobileDrawUndoButton = createElement(
          "button",
          "mobile-parcel-draw-action mobile-parcel-draw-undo",
          "ย้อนจุด",
        );
        uiIcons.setActionLabel(mobileDrawUndoButton, "ย้อนจุด");
        mobileDrawUndoButton.type = "button";
        mobileDrawUndoButton.disabled = true;
        const mobileDrawAddButton = createElement(
          "button",
          "mobile-parcel-draw-action mobile-parcel-draw-add",
          "เพิ่มจุด",
        );
        uiIcons.setActionLabel(mobileDrawAddButton, "เพิ่มจุด");
        mobileDrawAddButton.type = "button";
        const mobileDrawFinishButton = createElement(
          "button",
          "mobile-parcel-draw-action mobile-parcel-draw-finish",
          "เสร็จสิ้น",
        );
        uiIcons.setActionLabel(mobileDrawFinishButton, "เสร็จสิ้น");
        mobileDrawFinishButton.type = "button";
        mobileDrawFinishButton.disabled = true;
        mobileDrawActions.append(
          mobileDrawUndoButton,
          mobileDrawAddButton,
          mobileDrawFinishButton,
        );
        mobileDrawHud.append(
          mobileDrawHint,
          mobileDrawReticle,
          mobileDrawDistance,
          mobileDrawHelpButton,
          mobileDrawCoordinateButton,
          mobileDrawHelp,
          mobileDrawCancelButton,
          mobileDrawActions,
        );

        L.DomEvent.disableClickPropagation(container);
        L.DomEvent.disableScrollPropagation(container);
        L.DomEvent.disableClickPropagation(parcelPanel);
        L.DomEvent.disableScrollPropagation(parcelPanel);

        drawButton.addEventListener("click", () => {
          closeParcelMenu();
          handlers.onDraw();
        });
        saveButton.addEventListener("click", handlers.onSaveEdit);
        cancelButton.addEventListener("click", handlers.onCancelEdit);
        savedParcelButton.addEventListener("click", () => {
          closeParcelMenu();
          closeTemporaryParcelPanel();
          handlers.onOpenSavedParcels?.();
        });
        temporaryParcelButton.addEventListener("click", toggleTemporaryParcelPanel);
        closeButton.addEventListener("click", closeTemporaryParcelPanel);
        if (typeof handlers.onMobileUndoVertex === "function") {
          mobileDrawUndoButton.addEventListener("click", handlers.onMobileUndoVertex);
        }
        if (typeof handlers.onMobileAddVertex === "function") {
          mobileDrawAddButton.addEventListener("click", handlers.onMobileAddVertex);
        }
        if (typeof handlers.onMobileFinish === "function") {
          mobileDrawFinishButton.addEventListener("click", handlers.onMobileFinish);
        }
        const cancelDrawHandler = handlers.onCancelDraw || handlers.onDraw;
        if (typeof cancelDrawHandler === "function") {
          mobileDrawCancelButton.addEventListener("click", cancelDrawHandler);
        }

        parcelMenu.append(drawButton, savedParcelButton);
        container.append(menuToggle, parcelMenu, saveButton, cancelButton, parcelPanel);
        document.body.appendChild(temporaryParcelButton);
        document.body.appendChild(mobileDrawHud);
        document.body.appendChild(desktopDrawTools);
        parcelControlState.desktopDrawTools = desktopDrawTools;

        parcelControlState.drawButton = drawButton;
        parcelControlState.menuToggle = menuToggle;
        parcelControlState.closeMenu = closeParcelMenu;
        parcelControlState.controlContainer = container;
        parcelControlState.saveButton = saveButton;
        parcelControlState.cancelButton = cancelButton;
        parcelControlState.savedParcelButton = savedParcelButton;
        parcelControlState.temporaryParcelButton = temporaryParcelButton;
        parcelControlState.parcelPanel = parcelPanel;
        parcelControlState.parcelList = parcelList;
        parcelControlState.mobileDrawHud = mobileDrawHud;
        parcelControlState.mobileDrawHint = mobileDrawHint;
        parcelControlState.mobileDrawUndoButton = mobileDrawUndoButton;
        parcelControlState.mobileDrawAddButton = mobileDrawAddButton;
        parcelControlState.mobileDrawFinishButton = mobileDrawFinishButton;
        parcelControlState.mobileDrawCancelButton = mobileDrawCancelButton;
        parcelControlState.mobileDrawHelp = mobileDrawHelp;
        parcelControlState.mobileDrawCoordinateButton = mobileDrawCoordinateButton;
        parcelControlState.mobileDrawReticle = mobileDrawReticle;
        parcelControlState.mobileDrawDistance = mobileDrawDistance;
        updateParcelButtonVisibility();

        return container;
      },
    });

    return new ParcelDrawControl().addTo(map);
  }

  function setParcelControlState(options) {
    const isEditing = Boolean(options?.isEditing);
    const drawDisabled = Boolean(options?.drawDisabled);
    const isDrawing = Boolean(options?.isDrawing);
    const isSaving = Boolean(options?.isSaving);
    const drawingVertexCount = Number.isInteger(options?.drawingVertexCount)
      ? Math.max(0, options.drawingVertexCount)
      : 0;
    const drawingAreaRai = Number.isFinite(options?.drawingAreaRai)
      ? Math.max(0, options.drawingAreaRai)
      : null;
    const hideDraw = Boolean(options?.hideDraw);
    const hideParcelList = Boolean(options?.hideParcelList);
    const saveText = options?.saveText || TEXT.saveEdit;
    const cancelText = options?.cancelText || TEXT.cancelEdit;

    parcelControlState.hideParcelButtons = hideParcelList;
    if (parcelControlState.menuToggle) {
      parcelControlState.menuToggle.hidden = isEditing || hideDraw || (isDrawing && isMobileLayout());
      parcelControlState.controlContainer.classList.toggle("is-editing", isEditing);
      if (isEditing || isDrawing || hideDraw) parcelControlState.closeMenu();
    }

    if (parcelControlState.drawButton) {
      parcelControlState.drawButton.hidden = hideDraw || (isDrawing && isMobileLayout());
      parcelControlState.drawButton.disabled = drawDisabled;
      uiIcons.setActionLabel(
        parcelControlState.drawButton,
        isDrawing ? "ยกเลิกการวาด" : TEXT.drawParcel,
      );
      parcelControlState.drawButton.classList.toggle("is-active", isDrawing);
      parcelControlState.drawButton.setAttribute("aria-pressed", isDrawing ? "true" : "false");
    }
    if (parcelControlState.saveButton) {
      parcelControlState.saveButton.hidden = !isEditing;
      parcelControlState.saveButton.disabled = !isEditing || isSaving;
      uiIcons.setActionLabel(parcelControlState.saveButton, saveText, "save");
    }
    if (parcelControlState.cancelButton) {
      parcelControlState.cancelButton.hidden = !isEditing;
      parcelControlState.cancelButton.disabled = !isEditing || isSaving;
      uiIcons.setActionLabel(parcelControlState.cancelButton, cancelText, "cancel");
    }
    if (parcelControlState.desktopDrawTools) {
      parcelControlState.desktopDrawTools.hidden = !isDrawing || isMobileLayout();
    }
    if (parcelControlState.mobileDrawHud) {
      parcelControlState.mobileDrawHud.hidden = !isDrawing || !isMobileLayout();
    }
    if (!isDrawing && parcelControlState.mobileDrawHelp?.open) parcelControlState.mobileDrawHelp.close();
    if (parcelControlState.mobileDrawCoordinateButton) {
      parcelControlState.mobileDrawCoordinateButton.setAttribute("aria-pressed", String(Boolean(options?.drawingCoordinateVisible)));
    }
    if (parcelControlState.mobileDrawHint) {
      const countText = drawingVertexCount > 0
        ? `${drawingVertexCount} จุด`
        : "ยังไม่มีจุด";
      const areaText = formatters.formatThaiLandArea((drawingAreaRai || 0) * 1600);
      parcelControlState.mobileDrawHint.textContent =
        `${areaText} · ${countText}`;
    }
    if (parcelControlState.mobileDrawUndoButton) {
      parcelControlState.mobileDrawUndoButton.disabled = drawingVertexCount === 0;
    }
    if (parcelControlState.mobileDrawAddButton) {
      parcelControlState.mobileDrawAddButton.disabled = !isDrawing;
    }
    if (parcelControlState.mobileDrawFinishButton) {
      parcelControlState.mobileDrawFinishButton.disabled = drawingVertexCount < 4;
    }
    if (isDrawing) {
      closeMobileLayerDrawer();
    }
    setBodyClass("mobile-parcel-drawing", isDrawing && isMobileLayout());
    setBodyClass("desktop-parcel-drawing", isDrawing && !isMobileLayout());
    updateParcelButtonVisibility();
  }

  return (window.MapUi = {
    setDrawingPreview({ distance, snapped }) {
      parcelControlState.mobileDrawReticle?.classList.toggle("is-snapped", Boolean(snapped));
      if (parcelControlState.mobileDrawDistance) {
        parcelControlState.mobileDrawDistance.hidden = !Number.isFinite(distance);
        parcelControlState.mobileDrawDistance.textContent = Number.isFinite(distance)
          ? `${distance.toLocaleString("th-TH", { maximumFractionDigits: 2 })} ม.` : "";
      }
    },
    addLayerControl: function (map, baseLayers, overlayLayers) {
      const layerControlBaseLayers = {
        GoogleSatellite: baseLayers.googleSatellite,
        OpenStreetMap: baseLayers.openStreetMap,
      };

      const layerControlOverlayLayers = {};
      const addOverlay = (label, layer) => {
        if (layer) {
          layerControlOverlayLayers[label] = layer;
        }
      };

      addOverlay("ขอบเขตประเทศไทย", overlayLayers.thailandProvince);
      addOverlay("ขอบเขตตำบล", overlayLayers.tambonLayer);
      addOverlay("ขอบเขตอำเภอ", overlayLayers.amphoeLayer);
      addOverlay("ขอบเขตลุ่มน้ำหลัก", overlayLayers.mainBasinLayer);
      addOverlay("ขอบเขตลุ่มน้ำย่อย", overlayLayers.subBasinLayer);
      addOverlay("แม่น้ำและลำห้วย", overlayLayers.streamLayer);
      addOverlay("คลองชลประทาน", overlayLayers.irrigationCanalLayer);
      addOverlay("ความเหมาะสมปลูกข้าว — ทุกระดับ", overlayLayers.ricePotentialAllLayer);
      addOverlay("ความเหมาะสมปลูกข้าวโพด — ทุกระดับ", overlayLayers.maizePotentialAllLayer);
      addOverlay(
        "พื้นที่น้ำท่วมซ้ำซาก",
        overlayLayers.floodRecurrenceLayer,
      );
      addOverlay(
        "พื้นที่ภัยแล้งซ้ำซาก",
        overlayLayers.droughtRecurrenceLayer,
      );

      const control = L.control
        .layers(layerControlBaseLayers, layerControlOverlayLayers, {
          position: "topleft",
          collapsed: true,
        })
        .addTo(map);
      return enhanceMobileLayerControl(control);
    },
    isMobileLayout,
    isMobileLayerDrawerOpen,
    closeMobileLayerDrawer,
    addParcelDrawControl,
    setParcelControlState,
    setSavedParcelsControlVisible,
    setupLocationPanel,
    setConfirmEnabled,
    setLocationActionsEnabled,
    clearPointSelectionDisplay,
    setLineSummaryButtonState,
    setLineSummaryHandler,
    showLineSummaryStatus,
    clearLineSummaryStatus,
    syncMobilePointConfirmButton,
    closeCurrentResultPanel,
    showSavedParcelSelectionStatus,
    closeTemporaryParcelPanel,
    setResultPanelCloseHandler: function (handler) {
      resultPanelCloseHandler = typeof handler === "function" ? handler : null;
    },
    renderTemporaryParcelList,
    promptParcelName,
    createParcelSaveProgress,
    confirmAction,
    showGpsLoading,
    showGpsReady,
    showMapSelectionReady,
    showDragSelectionReady,
    showLocationMessage,
    showMapNotice,
    getGeolocationErrorMessage,
    showAnalysisLoading,
    showApiError,
    showNoDataResult,
    renderResultPanel,
    renderParcelResult,
    renderSavedParcelDetail,
    updateSavedParcelPhotos,
    closeParcelPhotoViewer,
    setSavedParcelPanelActions: function (actions) {
      savedParcelPanelActions = actions || {};
    },
    createPopupContent,
    createParcelPopupContent,
    text: TEXT,
  });
})(window);
