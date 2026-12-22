(function (window) {
  let selectedLocation = null;
  let locationMarker = null;
  let selectedPointRevision = 0;
  let accuracyCircle = null;
  let pointRequestController = null;
  let resultPopup = null;
  let currentPointResult = null;
  let confirmedPointKey = null;
  let lastConfirmedPoint = null;
  let isLineSummarySending = false;
  let lineSummaryCloseTimer = null;
  let hasLineSummarySent = false;
  let isPointAnalysisLoading = false;
  let appMap = null;
  let showFloodRasterPointDetail = null;
  let parcelDrawHandler = null;
  let isParcelDrawingActive = false;
  let drawingCancelPending = false;
  let currentDraftFormParcelId = null;
  let mobileParcelDrawingVertexCount = 0;
  let editingTemporaryParcelId = null;
  let selectedTemporaryParcelId = null;
  let editingOriginalGeometry = null;
  let currentDetailParcelId = null;
  let parcelDetailPanelOpen = false;
  let openedSavedParcelId = null;
  let pendingSavedParcelId = null;
  let savedParcelDetailRevision = 0;
  let pendingSavedParcelController = null;
  let activeSavedImageParcelId = null;
  let savedImageLoadRevision = 0;
  let savedImageController = null;
  const MAX_CACHED_SAVED_IMAGES = 25;
  const savedImageObjectUrls = new Map();
  const pendingSavedImageLoads = new Map();
  let activeSavedImageKeys = new Set();
  const savedParcelAnalysisById = new Map();
  const deletedSavedParcelIds = new Set();
  let ownedParcelLayerRevision = 0;
  let currentSavedParcel = null;
  let selectedSavedParcelId = null;
  let savedBoundaryEditState = null;
  const startupLocationGuard = window.MapDrawingTools.createStartupGuard();
  let drawingMeasureLayers = null;
  let drawingMeasureFrame = null;
  let drawingMapZooming = false;
  let drawingSnapPoint = null;
  let drawingCoordinateVisible = false;
  let drawingCoordinateMarker = null;
  let drawingCoordinateParcelId = null;

  const temporaryParcelLayers = new L.FeatureGroup();
  const temporaryParcels = new Map();
  const pendingTemporaryDeletes = new Set();
  const savedParcelLayers = new L.FeatureGroup();
  const savedParcelLayerById = new Map();
  const savedParcelRecordById = new Map();
  const savedBoundaryEditLayers = new L.FeatureGroup();
  window.addEventListener("pagehide", () => {
    temporaryParcels.forEach((parcel) => parcel.photos?.forEach((photo) => URL.revokeObjectURL(photo.previewUrl)));
    releaseSavedImages({ clearCache: true });
  });

  const GEOLOCATION_OPTIONS = {
    enableHighAccuracy: true,
    timeout: 15000,
    maximumAge: 0,
  };

  const TEMPORARY_PARCEL_STYLE = {
    color: "#0f766e",
    weight: 3,
    fillColor: "#2dd4bf",
    fillOpacity: 0.12,
  };

  const TEMPORARY_PARCEL_SELECTED_STYLE = {
    color: "#0f172a",
    weight: 4,
    fillColor: "#67e8f9",
    fillOpacity: 0.18,
    dashArray: "8 6",
  };

  const SAVED_PARCEL_STYLE = {
    color: "#166534",
    weight: 3,
    fillColor: "#22c55e",
    fillOpacity: 0.12,
  };

  const SAVED_PARCEL_SELECTED_STYLE = {
    color: "#ea580c",
    weight: 5,
    fillColor: "#fb923c",
    fillOpacity: 0.24,
  };

  const SAVED_PARCEL_EDIT_STYLE = {
    color: "#0f172a",
    weight: 4,
    fillColor: "#facc15",
    fillOpacity: 0.16,
    dashArray: "8 6",
  };

  const POLYGON_ANALYSIS_TIMEOUT_MS = 30000;
  const LINE_SUMMARY_CLOSE_DELAY_MS = 1000;
  const DETAIL_LINK_POINT_ZOOM = 17;

  const LINE_SUMMARY_MESSAGES = {
    sending: "กำลังส่งข้อมูลสรุปทาง LINE...",
    success: "ส่งข้อมูลแล้ว กำลังกลับไป LINE",
    missingPoint: "กรุณายืนยันตำแหน่งก่อนรับข้อมูลสรุป",
    lineUnavailable: "ไม่สามารถเชื่อมต่อ LINE ได้ กรุณาเปิดผ่านแอป LINE อีกครั้ง",
    validation: "ไม่สามารถส่งข้อมูลได้ กรุณายืนยันตำแหน่งอีกครั้ง",
    sessionExpired: "เซสชัน LINE หมดอายุ กรุณาปิดแล้วเปิดหน้านี้จาก LINE อีกครั้ง",
    rateLimited: "มีการส่งข้อมูลถี่เกินไป กรุณารอสักครู่แล้วลองใหม่",
    temporaryFailure: "ไม่สามารถส่งข้อมูลทาง LINE ได้ในขณะนี้ กรุณาลองอีกครั้ง",
    generalFailure: "ไม่สามารถส่งข้อมูลทาง LINE ได้ กรุณาลองอีกครั้ง",
  };

  function createFrontendId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }

    return `tmp-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
  }

  function cloneGeometry(geometry) {
    return JSON.parse(JSON.stringify(geometry));
  }

  function isValidSelectedLocation() {
    return window.MapPointState.isValidPoint(selectedLocation);
  }

  function getParcelInteractionMode() {
    if (savedBoundaryEditState) {
      return "saved-boundary-edit";
    }
    if (editingTemporaryParcelId) {
      return "temporary-edit";
    }
    if (isParcelDrawingActive) {
      return "drawing";
    }
    if (window.MapExploreMode?.isActive?.()) {
      return "explore";
    }
    return "normal";
  }

  function isParcelInteractionLocked() {
    return getParcelInteractionMode() !== "normal";
  }

  function createPointKey(location) {
    return window.MapPointState.createPointKey(location);
  }

  function hasConfirmedCurrentPoint() {
    return Boolean(
      currentPointResult &&
      confirmedPointKey &&
      createPointKey(selectedLocation) === confirmedPointKey,
    );
  }

  function syncPointConfirmationState() {
    window.MapUi.syncMobilePointConfirmButton({
      hasSelectedPoint: isValidSelectedLocation(),
      hasPendingPoint: isValidSelectedLocation() && !hasConfirmedCurrentPoint(),
      isLoading: isPointAnalysisLoading,
      isBlocked: isParcelInteractionLocked(),
      isLiffMode: isLiffModeEnabled(),
    });
  }

  function syncLocationActionState() {
    if (isParcelInteractionLocked()) {
      window.MapUi.setLocationActionsEnabled(false);
      syncPointConfirmationState();
      syncLineSummaryButtonState();
      window.MapExploreMode?.sync?.();
      return;
    }

    window.MapUi.setLocationActionsEnabled(true);
    window.MapUi.setConfirmEnabled(isValidSelectedLocation());
    syncPointConfirmationState();
    syncLineSummaryButtonState();
    window.MapExploreMode?.sync?.();
  }

  function isLiffModeEnabled() {
    return Boolean(window.MapLiffMode && window.MapLiffMode.isEnabled());
  }

  function isLiffConfirmationUnavailable() {
    return isLiffModeEnabled() && !window.MapLiffMode.isReady();
  }

  function getLiffUnavailableMessage() {
    return (
      (window.MapLiffMode && window.MapLiffMode.getErrorMessage()) ||
      "กรุณาเปิดหน้านี้ผ่านแอป LINE แล้วลองใหม่อีกครั้ง"
    );
  }

  function hasUsableLineSummaryPoint() {
    if (window.MapLiffMode?.isLocalDevAuth?.()) return false;
    return Boolean(
      lastConfirmedPoint &&
        window.MapPointState.isValidPoint(lastConfirmedPoint) &&
        hasConfirmedCurrentPoint() &&
        window.MapPointState.areSamePoints(lastConfirmedPoint, selectedLocation),
    );
  }

  function clearLineSummaryCloseTimer() {
    if (!lineSummaryCloseTimer) {
      return;
    }

    window.clearTimeout(lineSummaryCloseTimer);
    lineSummaryCloseTimer = null;
  }

  function syncLineSummaryButtonState() {
    const hasSummaryPoint = hasUsableLineSummaryPoint();
    const isVisible = isLiffModeEnabled() && hasSummaryPoint;
    const text = hasLineSummarySent
      ? window.MapUi.text.lineSummarySentShort
      : isLineSummarySending
        ? window.MapUi.text.lineSummarySendingShort
        : window.MapUi.text.lineSummary;

    window.MapUi.setLineSummaryButtonState({
      visible: isVisible,
      enabled:
        isVisible &&
        hasSummaryPoint &&
        !isLineSummarySending &&
        !hasLineSummarySent &&
        !isParcelInteractionLocked() &&
        !isLiffConfirmationUnavailable(),
      text,
      busy: isLineSummarySending,
    });
  }

  function invalidateConfirmedPoint(options = {}) {
    lastConfirmedPoint = null;
    hasLineSummarySent = false;
    clearLineSummaryCloseTimer();

    if (options.clearStatus !== false) {
      window.MapUi.clearLineSummaryStatus();
    }

    syncLineSummaryButtonState();
  }

  function setSelectedPoint(input, source, options = {}) {
    startupLocationGuard.cancel();
    if (!isParcelDrawingActive && drawingCoordinateMarker) clearDrawingCoordinate();
    const point = window.MapPointState.normalizePoint(input, undefined, { source });
    if (!point) {
      return null;
    }

    selectedLocation = point;
    selectedPointRevision += 1;
    invalidateConfirmedPoint(options.invalidateOptions || {});

    if (options.updateMarker !== false) {
      updateLocationMarker(selectedLocation);
    }

    if (options.accuracyCircle === "update") {
      updateAccuracyCircle(selectedLocation);
    } else if (options.accuracyCircle !== "keep") {
      removeAccuracyCircle();
    }

    return selectedLocation;
  }

  function removeLocationMarker() {
    if (locationMarker && appMap && typeof appMap.removeLayer === "function") {
      appMap.removeLayer(locationMarker);
    }
    locationMarker = null;
  }

  function clearPendingPointSelectionForParcelEdit() {
    if (!isValidSelectedLocation() || hasConfirmedCurrentPoint()) {
      syncLocationActionState();
      return;
    }

    selectedLocation = null;
    selectedPointRevision += 1;
    currentPointResult = null;
    confirmedPointKey = null;
    closeResultPopup();
    removeAccuracyCircle();
    removeLocationMarker();
    invalidateConfirmedPoint({ clearStatus: false });
    window.MapUi.setConfirmEnabled(false);
    syncLocationActionState();
  }

  function dismissSelectedPoint(event) {
    if (event?.originalEvent) L.DomEvent.stopPropagation(event.originalEvent);
    if (isParcelInteractionLocked() || locationMarker?.dragging?.moved?.()) return;
    startupLocationGuard.cancel();
    selectedLocation = null;
    selectedPointRevision += 1;
    pointRequestController?.abort();
    pointRequestController = null;
    isPointAnalysisLoading = false;
    currentPointResult = null;
    confirmedPointKey = null;
    closeResultPopup();
    locationMarker?.unbindPopup?.();
    removeAccuracyCircle();
    removeLocationMarker();
    invalidateConfirmedPoint();
    if (!parcelDetailPanelOpen && !selectedSavedParcelId && !currentDetailParcelId) {
      window.MapUi.closeCurrentResultPanel();
    }
    window.MapUi.clearPointSelectionDisplay();
    syncLocationActionState();
  }

  function markLineSummaryPointConfirmed(location) {
    if (!isLiffModeEnabled()) {
      syncLineSummaryButtonState();
      return;
    }

    const confirmedPoint = window.MapPointState.createConfirmedPoint(location);
    if (
      !confirmedPoint ||
      !hasConfirmedCurrentPoint() ||
      !window.MapPointState.areSamePoints(confirmedPoint, selectedLocation)
    ) {
      invalidateConfirmedPoint({ clearStatus: false });
      return;
    }

    lastConfirmedPoint = confirmedPoint;
    hasLineSummarySent = false;
    clearLineSummaryCloseTimer();
    window.MapUi.clearLineSummaryStatus();
    syncLineSummaryButtonState();
  }

  function getLineSummaryErrorMessage(error) {
    if (!error) {
      return LINE_SUMMARY_MESSAGES.generalFailure;
    }

    if (error.statusCode === 400) {
      return LINE_SUMMARY_MESSAGES.validation;
    }
    if (error.statusCode === 401) {
      return LINE_SUMMARY_MESSAGES.sessionExpired;
    }
    if (error.statusCode === 429) {
      return LINE_SUMMARY_MESSAGES.rateLimited;
    }
    if (error.statusCode === 502 || error.statusCode === 503) {
      return LINE_SUMMARY_MESSAGES.temporaryFailure;
    }
    if (error.name === "TypeError" || error.name === "AbortError") {
      return LINE_SUMMARY_MESSAGES.temporaryFailure;
    }

    return LINE_SUMMARY_MESSAGES.generalFailure;
  }

  function getPointAnalysisErrorMessage(error) {
    if (!isLiffModeEnabled()) {
      return null;
    }

    if (!error || error.statusCode !== 400) {
      return window.MapUi.text.apiError;
    }

    if (error.statusCode === 400) {
      return "ข้อมูลตำแหน่งไม่ถูกต้อง";
    }
    if (error.statusCode === 401) {
      return "ไม่สามารถยืนยันตัวตนกับ LINE ได้ กรุณาปิดแล้วเปิดใหม่";
    }
    if (error.statusCode === 502) {
      return "ไม่สามารถติดต่อบริการ LINE ได้ กรุณาลองใหม่";
    }

    return window.MapUi.text.apiError;
  }

  function reportSavedParcelStartupError(error) {
    if (!window.console || typeof window.console.warn !== "function") {
      return;
    }

    const message = error && error.message ? error.message : "unknown error";
    window.console.warn(`Saved parcel controls unavailable: ${message}`);
  }

  async function requestPointAnalysis(location, options) {
    return window.MapApi.getLocationReport(location.lat, location.lng, options);
  }

  function parseDetailLinkLocation() {
    if (isLiffModeEnabled()) {
      return null;
    }

    const params = new URLSearchParams(window.location.search);
    const hasLat = params.has("lat");
    const hasLng = params.has("lng");
    if (!hasLat && !hasLng) {
      return null;
    }
    if (!hasLat || !hasLng) {
      return null;
    }

    const lat = Number(params.get("lat"));
    const lng = Number(params.get("lng"));
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return null;
    }

    return {
      lat,
      lng,
      accuracy: null,
      source: "detail-link",
    };
  }

  async function processDetailLinkLocation() {
    const detailLocation = parseDetailLinkLocation();
    if (!detailLocation) {
      return;
    }

    const selectedPoint = setSelectedPoint(detailLocation, "detail-link");
    if (!selectedPoint) {
      return;
    }

    appMap.setView(
      [selectedPoint.lat, selectedPoint.lng],
      Math.min(DETAIL_LINK_POINT_ZOOM, window.AppConfig.map.maxZoom || DETAIL_LINK_POINT_ZOOM),
    );
    window.MapUi.showMapSelectionReady(selectedPoint);
    syncLocationActionState();
    await confirmSelectedLocation();
  }

  async function sendConfirmedPointSummaryToLine() {
    if (isLineSummarySending) {
      return;
    }

    if (!isLiffModeEnabled() || !window.MapLiffMode || !window.MapLiffMode.isReady()) {
      window.MapUi.showLineSummaryStatus(LINE_SUMMARY_MESSAGES.lineUnavailable, "error");
      syncLineSummaryButtonState();
      return;
    }

    if (!hasUsableLineSummaryPoint()) {
      window.MapUi.showLineSummaryStatus(LINE_SUMMARY_MESSAGES.missingPoint, "error");
      syncLineSummaryButtonState();
      return;
    }

    const idToken = window.MapLiffMode.getIdToken();
    if (!idToken) {
      window.MapUi.showLineSummaryStatus(LINE_SUMMARY_MESSAGES.lineUnavailable, "error");
      syncLineSummaryButtonState();
      return;
    }

    const requestPoint = window.MapPointState.createConfirmedPoint(lastConfirmedPoint);
    const requestPointRevision = selectedPointRevision;
    if (!requestPoint || !window.MapPointState.areSamePoints(requestPoint, selectedLocation)) {
      invalidateConfirmedPoint({ clearStatus: false });
      window.MapUi.showLineSummaryStatus(LINE_SUMMARY_MESSAGES.validation, "error");
      syncLineSummaryButtonState();
      return;
    }

    isLineSummarySending = true;
    hasLineSummarySent = false;
    clearLineSummaryCloseTimer();
    syncLineSummaryButtonState();
    window.MapUi.showLineSummaryStatus(LINE_SUMMARY_MESSAGES.sending);

    try {
      const result = await window.MapApi.sendLineLocationSummary({
        idToken,
        lat: requestPoint.lat,
        lng: requestPoint.lng,
      });

      if (!result || result.ok !== true || result.status !== "SENT") {
        throw new Error("LINE summary request did not return SENT");
      }

      if (selectedPointRevision !== requestPointRevision || !window.MapPointState.areSamePoints(lastConfirmedPoint, requestPoint)) {
        return;
      }

      hasLineSummarySent = true;
      window.MapUi.showLineSummaryStatus(LINE_SUMMARY_MESSAGES.success, "success");
      syncLineSummaryButtonState();
      lineSummaryCloseTimer = window.setTimeout(() => {
        lineSummaryCloseTimer = null;
        if (
          window.MapLiffMode &&
          typeof window.MapLiffMode.isInClient === "function" &&
          window.MapLiffMode.isInClient() &&
          typeof window.MapLiffMode.closeWindow === "function"
        ) {
          window.MapLiffMode.closeWindow();
        }
      }, LINE_SUMMARY_CLOSE_DELAY_MS);
    } catch (error) {
      if (selectedPointRevision === requestPointRevision && window.MapPointState.areSamePoints(lastConfirmedPoint, requestPoint)) {
        hasLineSummarySent = false;
        window.MapUi.showLineSummaryStatus(getLineSummaryErrorMessage(error), "error");
      }
    } finally {
      isLineSummarySending = false;
      syncLineSummaryButtonState();
    }
  }

  function clearParcelDetailPanelState() {
    currentDetailParcelId = null;
    parcelDetailPanelOpen = false;
    clearSavedParcelHighlight();
  }

  function isParcelDetailPanelOpenFor(parcelId) {
    return parcelDetailPanelOpen && currentDetailParcelId === parcelId;
  }

  function renderOpenParcelDetailIfCurrent(parcel) {
    if (!parcel || !isParcelDetailPanelOpenFor(parcel.id)) {
      return;
    }

    window.MapUi.renderParcelResult(parcel);
    renderTemporaryParcelSaveAction(parcel);
  }

  function hasUnsavedAnalyzedTemporaryParcel() {
    return [...temporaryParcels.values()].some((parcel) => {
      const persistence = window.MapParcelState.ensurePersistenceState(parcel);
      return parcel.analysisStatus === "success" && !persistence.savedParcelId;
    });
  }

  function renderTemporaryParcelSaveAction(parcel) {
    if (!window.MapParcelManagement) {
      return;
    }

    // Drafts are managed only by the details form, not a separate save launcher.
    window.MapParcelManagement.renderSaveAction(null);
  }

  function clearSavedParcelHighlight(options = {}) {
    savedParcelDetailRevision += 1;
    pendingSavedParcelController?.abort();
    pendingSavedParcelController = null;
    window.MapUi.showSavedParcelSelectionStatus?.(null);
    releaseSavedImages();
    selectedSavedParcelId = null;
    refreshSavedParcelStyles();
    currentSavedParcel = null;
    openedSavedParcelId = null;
    pendingSavedParcelId = null;
    if (options.closeResult) {
      window.MapUi.closeCurrentResultPanel();
    }
  }

  function rememberSavedParcel(parcel) {
    if (parcel && parcel.id) {
      savedParcelRecordById.set(parcel.id, parcel);
    }
  }

  function getRememberedSavedParcel(parcelId) {
    return savedParcelRecordById.get(parcelId) ||
      (currentSavedParcel && currentSavedParcel.id === parcelId ? currentSavedParcel : null);
  }

  function getSavedParcelStyle(parcelId) {
    return parcelId === selectedSavedParcelId
      ? SAVED_PARCEL_SELECTED_STYLE
      : SAVED_PARCEL_STYLE;
  }

  function applySavedParcelStyle(parcelId) {
    const layer = savedParcelLayerById.get(parcelId);
    if (layer && typeof layer.setStyle === "function") {
      layer.setStyle(getSavedParcelStyle(parcelId));
    }
  }

  function refreshSavedParcelStyles() {
    savedParcelLayerById.forEach((layer, parcelId) => {
      if (layer && typeof layer.setStyle === "function") {
        layer.setStyle(getSavedParcelStyle(parcelId));
      }
    });
  }

  function stopSavedParcelClick(event) {
    if (event && typeof event.stopPropagation === "function") {
      event.stopPropagation();
    }
    if (
      event &&
      event.originalEvent &&
      L.DomEvent &&
      typeof L.DomEvent.stopPropagation === "function"
    ) {
      L.DomEvent.stopPropagation(event.originalEvent);
    }
  }

  function bindSavedParcelLayerClick(parcel, layer) {
    if (!layer || layer._mapPhayaoSavedParcelClickBound) {
      return;
    }

    layer._mapPhayaoSavedParcelClickBound = true;
    layer._mapPhayaoParcelId = parcel.id;
    layer.on("click", (event) => {
      stopSavedParcelClick(event);
      if (savedBoundaryEditState) {
        return;
      }

      const parcelId = layer._mapPhayaoParcelId || parcel.id;
      const parcelRecord = getRememberedSavedParcel(parcelId) || parcel;
      openSavedParcel(parcelRecord, { fitBounds: false, source: "map" });
    });
  }

  function createSavedParcelLayer(parcel) {
    if (!window.MapParcelState.isValidGeoJsonGeometry(parcel?.geometry)) {
      throw new Error("ไม่สามารถแสดงขอบเขตแปลงได้");
    }

    rememberSavedParcel(parcel);
    const layer = L.geoJSON(
      {
        type: "Feature",
        geometry: parcel.geometry,
        properties: {
          parcelId: parcel.id,
        },
      },
      {
        style: getSavedParcelStyle(parcel.id),
        interactive: true,
        bubblingMouseEvents: false,
        onEachFeature: (feature, childLayer) => {
          if (feature && feature.properties) {
            feature.properties.parcelId = parcel.id;
          }
          bindSavedParcelLayerClick(parcel, childLayer);
        },
      },
    );

    layer._mapPhayaoParcelId = parcel.id;
    if (typeof layer.eachLayer === "function") {
      layer.eachLayer((childLayer) => {
        childLayer._mapPhayaoParcelId = parcel.id;
        bindSavedParcelLayerClick(parcel, childLayer);
      });
    } else {
      bindSavedParcelLayerClick(parcel, layer);
    }

    return layer;
  }

  function removeSavedParcelLayer(parcelId) {
    const layer = savedParcelLayerById.get(parcelId);
    if (!layer) {
      return;
    }
    savedParcelLayers.removeLayer(layer);
    savedParcelLayerById.delete(parcelId);
    savedParcelRecordById.delete(parcelId);
  }

  function upsertSavedParcelLayer(parcel) {
    if (!parcel || !parcel.id) {
      return null;
    }

    removeSavedParcelLayer(parcel.id);
    const layer = createSavedParcelLayer(parcel);
    savedParcelLayerById.set(parcel.id, layer);
    layer.addTo(savedParcelLayers);
    return layer;
  }

  function renderOwnedParcelLayers(parcels) {
    const ownedParcels = Array.isArray(parcels) ? parcels : [];
    const selectedParcelStillExists = ownedParcels.some(
      (parcel) => parcel && parcel.id === selectedSavedParcelId,
    );
    let rendered = 0;
    let skipped = 0;

    savedParcelLayers.clearLayers();
    savedParcelLayerById.clear();
    savedParcelRecordById.clear();

    if (!selectedParcelStillExists) {
      if (pendingSavedParcelId) {
        savedParcelDetailRevision += 1;
        pendingSavedParcelController?.abort();
        pendingSavedParcelController = null;
        pendingSavedParcelId = null;
        window.MapUi.showSavedParcelSelectionStatus?.(null);
      }
      selectedSavedParcelId = null;
      currentSavedParcel = null;
      openedSavedParcelId = null;
    }

    ownedParcels.forEach((parcel) => {
      if (!window.MapParcelState.isValidGeoJsonGeometry(parcel?.geometry)) {
        skipped += 1;
        return;
      }
      upsertSavedParcelLayer(parcel);
      rendered += 1;
    });

    if (selectedSavedParcelId && !savedParcelLayerById.has(selectedSavedParcelId)) {
      selectedSavedParcelId = null;
      currentSavedParcel = null;
      openedSavedParcelId = null;
    }

    refreshSavedParcelStyles();
    return { rendered, skipped };
  }

  function selectSavedParcelLayer(parcel) {
    const layer = savedParcelLayerById.get(parcel.id) || upsertSavedParcelLayer(parcel);
    if (!layer) {
      throw new Error("ไม่สามารถแสดงขอบเขตแปลงได้");
    }

    rememberSavedParcel(parcel);
    selectedSavedParcelId = parcel.id;
    refreshSavedParcelStyles();
    currentSavedParcel = parcel;
    openedSavedParcelId = parcel.id;

    return layer;
  }

  function focusSavedParcelLayer(parcel) {
    const layer = savedParcelLayerById.get(parcel.id);
    if (!layer) {
      return;
    }

    const bounds = layer.getBounds();
    if (bounds && bounds.isValid && bounds.isValid()) {
      appMap.fitBounds(bounds, {
        paddingTopLeft: [24, 96],
        paddingBottomRight: [24, 150],
        maxZoom: 18,
      });
    }
  }

  async function refreshOwnedParcelLayersFromApi() {
    const requestRevision = ++ownedParcelLayerRevision;
    const result = await window.MapApi.listMyParcels();
    if (requestRevision !== ownedParcelLayerRevision) {
      return null;
    }
    return renderOwnedParcelLayers(result?.parcels);
  }

  async function getOwnedParcelDetail(parcel, options) {
    const rememberedParcel = getRememberedSavedParcel(parcel?.id);
    if (window.MapParcelState.isValidGeoJsonGeometry(rememberedParcel?.geometry) &&
      Array.isArray(rememberedParcel.images)) {
      return rememberedParcel;
    }

    if (window.MapParcelState.isValidGeoJsonGeometry(parcel?.geometry) && Array.isArray(parcel.images)) {
      return parcel;
    }

    const response = await window.MapApi.getMyParcel(parcel.id, options);
    return response.parcel;
  }

  function savedImageKey(parcelId, imageId) {
    return `${parcelId}/${imageId}`;
  }

  function clearSavedImageCacheForParcel(parcelId, imageIds) {
    const prefix = `${parcelId}/`;
    for (const [key, url] of savedImageObjectUrls) {
      if (key.startsWith(prefix) && (!imageIds || !imageIds.has(key.slice(prefix.length)))) {
        URL.revokeObjectURL(url);
        savedImageObjectUrls.delete(key);
      }
    }
  }

  function evictUnusedSavedImages() {
    for (const [key, url] of savedImageObjectUrls) {
      if (savedImageObjectUrls.size <= MAX_CACHED_SAVED_IMAGES) break;
      if (activeSavedImageKeys.has(key)) continue;
      URL.revokeObjectURL(url);
      savedImageObjectUrls.delete(key);
    }
  }

  function releaseSavedImages({ clearCache = false } = {}) {
    savedImageLoadRevision += 1;
    savedImageController?.abort();
    savedImageController = null;
    pendingSavedImageLoads.clear();
    if (savedImageObjectUrls.size) window.MapUi.closeParcelPhotoViewer?.();
    activeSavedImageKeys = new Set();
    activeSavedImageParcelId = null;
    if (clearCache) {
      savedImageObjectUrls.forEach((url) => URL.revokeObjectURL(url));
      savedImageObjectUrls.clear();
    }
  }

  function setInitialSavedPhotos(parcel) {
    const ids = new Set((parcel.images || []).map((image) => image.id));
    if (activeSavedImageParcelId !== parcel.id ||
      [...pendingSavedImageLoads.keys()].some((key) => !ids.has(key.slice(`${parcel.id}/`.length)))) {
      releaseSavedImages();
    }
    clearSavedImageCacheForParcel(parcel.id, ids);
    activeSavedImageParcelId = parcel.id;
    activeSavedImageKeys = new Set([...ids].map((id) => savedImageKey(parcel.id, id)));
    savedImageController ||= new AbortController();
    savedImageLoadRevision += 1;
    parcel.photosLoading = false;
    parcel.photos = (parcel.images || []).map((image) => {
      const key = savedImageKey(parcel.id, image.id);
      const url = savedImageObjectUrls.get(key) || null;
      if (url) {
        savedImageObjectUrls.delete(key);
        savedImageObjectUrls.set(key, url);
        window.console?.info?.("[ParcelImageRead] CACHE_HIT");
      }
      return { ...image, previewUrl: url, loading: !url };
    });
  }

  function fetchSavedImage(parcelId, imageId) {
    const key = savedImageKey(parcelId, imageId);
    let pending = pendingSavedImageLoads.get(key);
    if (pending) return pending;
    const controller = savedImageController;
    pending = window.MapApi.getParcelImageBlob(parcelId, imageId, { signal: controller.signal })
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        if (controller.signal.aborted || activeSavedImageParcelId !== parcelId) {
          URL.revokeObjectURL(url);
          return null;
        }
        savedImageObjectUrls.set(key, url);
        evictUnusedSavedImages();
        return url;
      })
      .finally(() => {
        if (pendingSavedImageLoads.get(key) === pending) pendingSavedImageLoads.delete(key);
      });
    pendingSavedImageLoads.set(key, pending);
    return pending;
  }

  function loadSavedPhotos(parcel) {
    const revision = savedImageLoadRevision;
    parcel.photos.filter((photo) => photo.loading).forEach(async (photo) => {
      try {
        photo.previewUrl = await fetchSavedImage(parcel.id, photo.id);
        photo.loadError = !photo.previewUrl;
      } catch (error) {
        photo.loadError = true;
      }
      photo.loading = false;
      if (revision === savedImageLoadRevision && activeSavedImageParcelId === parcel.id) {
        window.MapUi.updateSavedParcelPhotos(parcel.id, parcel.photos);
      }
    });
  }

  async function openSavedParcel(parcel, options = {}) {
    if (!parcel || !parcel.id || deletedSavedParcelIds.has(parcel.id)) {
      return;
    }

    if (hasUnsavedAnalyzedTemporaryParcel() && options.confirmUnsaved !== false) {
      const shouldOpen = await window.MapParcelManagement.confirmOpenSavedParcel();
      if (!shouldOpen || deletedSavedParcelIds.has(parcel.id)) {
        return;
      }
    }

    if (selectedSavedParcelId || parcelDetailPanelOpen) window.MapUi.closeCurrentResultPanel();
    const requestRevision = ++savedParcelDetailRevision;
    pendingSavedParcelController?.abort();
    const controller = new AbortController();
    pendingSavedParcelController = controller;
    pendingSavedParcelId = parcel.id;
    let focusedBeforeDetail = false;

    try {
      if (savedParcelLayerById.has(parcel.id) || window.MapParcelState.isValidGeoJsonGeometry(parcel.geometry)) {
        selectSavedParcelLayer(parcel);
        if (options.fitBounds) {
          focusSavedParcelLayer(parcel);
          focusedBeforeDetail = true;
        }
      }
      window.MapParcelManagement.closeMyParcelsSheet();
      window.MapUi.showSavedParcelSelectionStatus?.("loading");
      const detail = await getOwnedParcelDetail(parcel, { signal: controller.signal });
      if (
        deletedSavedParcelIds.has(parcel.id) || !window.MapParcelState.shouldAcceptDetailResponse(
          parcel.id,
          pendingSavedParcelId,
          requestRevision,
          savedParcelDetailRevision,
        )
      ) {
        return;
      }
      selectSavedParcelLayer(detail);
      if (options.fitBounds && !focusedBeforeDetail) focusSavedParcelLayer(detail);
      window.MapUi.showSavedParcelSelectionStatus?.(null);
      setInitialSavedPhotos(detail);
      window.MapUi.renderSavedParcelDetail(detail);
      loadSavedPhotos(detail);
    } catch (error) {
      if (deletedSavedParcelIds.has(parcel.id) || !window.MapParcelState.shouldAcceptDetailResponse(
        parcel.id, pendingSavedParcelId, requestRevision, savedParcelDetailRevision,
      )) {
        return;
      }
      window.MapUi.showSavedParcelSelectionStatus?.("error", () => {
        if (requestRevision === savedParcelDetailRevision && pendingSavedParcelId === parcel.id) {
          return openSavedParcel(parcel, { ...options, confirmUnsaved: false });
        }
        return undefined;
      });
    } finally {
      if (pendingSavedParcelController === controller) {
        pendingSavedParcelController = null;
      }
    }
  }

  async function analyzeSavedParcel(parcel, options = {}) {
    if (!parcel || !parcel.id || deletedSavedParcelIds.has(parcel.id)) {
      return;
    }

    if (selectedSavedParcelId || parcelDetailPanelOpen) window.MapUi.closeCurrentResultPanel();
    const requestRevision = ++savedParcelDetailRevision;
    pendingSavedParcelController?.abort();
    const controller = new AbortController();
    pendingSavedParcelController = controller;
    pendingSavedParcelId = parcel.id;
    try {
      if (savedParcelLayerById.has(parcel.id) || window.MapParcelState.isValidGeoJsonGeometry(parcel.geometry)) {
        selectSavedParcelLayer(parcel);
        focusSavedParcelLayer(parcel);
      }
      window.MapParcelManagement.closeMyParcelsSheet();
      window.MapUi.showSavedParcelSelectionStatus?.("loading");
      const detail = await getOwnedParcelDetail(parcel, { signal: controller.signal });
      if (deletedSavedParcelIds.has(parcel.id) || !window.MapParcelState.shouldAcceptDetailResponse(
        parcel.id, pendingSavedParcelId, requestRevision, savedParcelDetailRevision,
      )) {
        return;
      }
      selectSavedParcelLayer(detail);
      focusSavedParcelLayer(detail);
      window.MapUi.showSavedParcelSelectionStatus?.(null);
      window.MapUi.renderParcelResult({
        id: detail.id,
        name: detail.parcelName || detail.parcelCode,
        savedParcel: detail,
        analysisStatus: "loading",
      });

      const cached = options.reuseCachedResult ? savedParcelAnalysisById.get(detail.id) : null;
      const analysis = cached && cached.updatedAt === detail.updatedAt && cached.updatedAt === parcel.updatedAt
        ? cached.analysis
        : await window.MapApi.analyzeMyParcel(detail.id, { signal: controller.signal });
      if (deletedSavedParcelIds.has(parcel.id) || openedSavedParcelId !== detail.id || !window.MapParcelState.shouldAcceptDetailResponse(
        parcel.id, pendingSavedParcelId, requestRevision, savedParcelDetailRevision,
      )) {
        return;
      }
      savedParcelAnalysisById.set(detail.id, { updatedAt: detail.updatedAt, analysis });
      setInitialSavedPhotos(detail);
      window.MapUi.renderParcelResult({
        id: detail.id,
        name: detail.parcelName || detail.parcelCode,
        savedParcel: detail,
        analysisStatus: "success",
        analysis,
        photos: detail.photos,
        photosLoading: detail.photosLoading,
      });
      loadSavedPhotos(detail);
    } catch (error) {
      if (deletedSavedParcelIds.has(parcel.id) || !window.MapParcelState.shouldAcceptDetailResponse(
        parcel.id, pendingSavedParcelId, requestRevision, savedParcelDetailRevision,
      )) {
        return;
      }
      window.MapUi.showSavedParcelSelectionStatus?.(null);
      window.MapUi.renderSavedParcelDetail(parcel, window.MapParcelManagement.getFriendlyError(error));
    } finally {
      if (pendingSavedParcelController === controller) {
        pendingSavedParcelController = null;
      }
    }
  }

  function handleSavedParcelUpdated(parcel) {
    if (parcel && parcel.id) {
      savedParcelAnalysisById.delete(parcel.id);
      rememberSavedParcel(parcel);
      upsertSavedParcelLayer(parcel);
      if (window.MapParcelManagement.replaceCachedParcel) {
        window.MapParcelManagement.replaceCachedParcel(parcel);
      }
    }
    if (!parcel || parcel.id !== openedSavedParcelId) {
      return;
    }
    currentSavedParcel = {
      ...currentSavedParcel,
      ...parcel,
      geometry: parcel.geometry || currentSavedParcel?.geometry,
    };
    setInitialSavedPhotos(currentSavedParcel);
    window.MapUi.renderSavedParcelDetail(currentSavedParcel);
    loadSavedPhotos(currentSavedParcel);
  }

  function handleSavedParcelDeleted(parcelId) {
    deletedSavedParcelIds.add(parcelId);
    savedParcelAnalysisById.delete(parcelId);
    if (activeSavedImageParcelId === parcelId) releaseSavedImages();
    clearSavedImageCacheForParcel(parcelId);
    if (pendingSavedParcelId === parcelId || openedSavedParcelId === parcelId) {
      savedParcelDetailRevision += 1;
      if (pendingSavedParcelId === parcelId) {
        pendingSavedParcelController?.abort();
        pendingSavedParcelController = null;
      }
      pendingSavedParcelId = null;
    }
    if (savedBoundaryEditState && savedBoundaryEditState.parcelId === parcelId) {
      cancelSavedBoundaryEdit({ silent: true });
    }
    removeSavedParcelLayer(parcelId);
    if (parcelId !== openedSavedParcelId) {
      return;
    }
    clearSavedParcelHighlight({ closeResult: true });
  }

  function getSavedBoundaryEditFeatures(geometry) {
    if (!geometry || geometry.type === "Polygon") {
      return [{
        type: "Feature",
        geometry: cloneGeometry(geometry),
        properties: {},
      }];
    }

    if (geometry.type === "MultiPolygon") {
      return geometry.coordinates.map((coordinates, index) => ({
        type: "Feature",
        geometry: {
          type: "Polygon",
          coordinates: cloneGeometry(coordinates),
        },
        properties: {
          partIndex: index,
        },
      }));
    }

    return [];
  }

  function createSavedBoundaryEditLayers(geometry, parcelId) {
    const layers = [];
    getSavedBoundaryEditFeatures(geometry).forEach((feature, partIndex) => {
      const geoJsonLayer = L.geoJSON(feature, {
        style: SAVED_PARCEL_EDIT_STYLE,
        interactive: true,
        bubblingMouseEvents: false,
      });
      const childLayers =
        typeof geoJsonLayer.getLayers === "function" ? geoJsonLayer.getLayers() : [geoJsonLayer];

      childLayers.forEach((layer) => {
        if (!layer || typeof layer.toGeoJSON !== "function") {
          return;
        }
        layer._mapPhayaoParcelId = parcelId;
        layer._mapPhayaoSavedBoundaryEdit = true;
        layer._mapPhayaoSavedBoundaryPartIndex = partIndex;
        if (typeof layer.setStyle === "function") {
          layer.setStyle(SAVED_PARCEL_EDIT_STYLE);
        }
        if (typeof layer.on === "function") {
          layer.on("click", stopSavedParcelClick);
        }
        layers.push(layer);
      });
    });
    return layers;
  }

  function isEditableLayerEditingEnabled(layer) {
    if (!layer || !layer.editing) {
      return false;
    }
    if (typeof layer.editing.enabled === "function") {
      return layer.editing.enabled();
    }
    if (typeof layer.editing.enabled === "boolean") {
      return layer.editing.enabled;
    }
    return true;
  }

  function enableSavedBoundaryEditing(layer) {
    if (!layer || !layer.editing || typeof layer.editing.enable !== "function") {
      throw new Error("Leaflet Draw editing is unavailable for this parcel layer");
    }
    layer.editing.enable();
    if (!isEditableLayerEditingEnabled(layer)) {
      throw new Error("Leaflet Draw editing did not activate for this parcel layer");
    }
  }

  function disableSavedBoundaryEditing(layers) {
    (Array.isArray(layers) ? layers : []).forEach((layer) => {
      if (layer && layer.editing && typeof layer.editing.disable === "function") {
        layer.editing.disable();
      }
    });
  }

  function getGeometryFromLayer(layer) {
    if (!layer || typeof layer.toGeoJSON !== "function") {
      return null;
    }

    const geojson = layer.toGeoJSON();
    if (!geojson) {
      return null;
    }
    return geojson.type === "Feature" ? geojson.geometry : geojson.geometry || geojson;
  }

  function getGeometryFromEditLayers(layers, originalGeometryType) {
    const polygonCoordinates = [];
    (Array.isArray(layers) ? layers : []).forEach((layer) => {
      const geometry = getGeometryFromLayer(layer);
      if (!geometry) {
        return;
      }
      if (geometry.type === "Polygon") {
        polygonCoordinates.push(geometry.coordinates);
      } else if (geometry.type === "MultiPolygon") {
        geometry.coordinates.forEach((coordinates) => polygonCoordinates.push(coordinates));
      }
    });

    if (polygonCoordinates.length === 0) {
      return null;
    }

    if (originalGeometryType === "MultiPolygon" || polygonCoordinates.length > 1) {
      return {
        type: "MultiPolygon",
        coordinates: polygonCoordinates,
      };
    }

    return {
      type: "Polygon",
      coordinates: polygonCoordinates[0],
    };
  }

  function getSavedBoundaryEditParcelName(parcel) {
    return parcel?.parcelName || parcel?.parcelCode || "แปลง";
  }

  function getSavedBoundaryEditErrorMessage(error) {
    if (error && error.statusCode === 401) {
      return "กรุณาเปิดระบบผ่าน LINE ใหม่อีกครั้ง";
    }
    if (error && error.statusCode === 404) {
      return "ไม่พบแปลงนี้หรือไม่มีสิทธิ์เข้าถึง";
    }
    if (error && error.statusCode === 400 && error.message) {
      return error.message;
    }
    return "ไม่สามารถบันทึกขอบเขตแปลงได้ กรุณาลองใหม่";
  }

  function syncSavedBoundaryEditControls(isSaving = false) {
    window.MapUi.setParcelControlState({
      isEditing: true,
      drawDisabled: true,
      hideDraw: true,
      hideParcelList: true,
      isSaving,
      saveText: isSaving ? "กำลังบันทึก..." : window.MapUi.text.saveBoundary,
      cancelText: window.MapUi.text.cancel,
    });
    syncLocationActionState();
  }

  function finishSavedBoundaryEdit(options = {}) {
    const state = savedBoundaryEditState;
    disableSavedBoundaryEditing(
      state && Array.isArray(state.layers)
        ? state.layers
        : state && state.layer
          ? [state.layer]
          : [],
    );
    savedBoundaryEditLayers.clearLayers();
    savedBoundaryEditState = null;
    window.MapUi.setParcelControlState({
      isEditing: false,
      drawDisabled: false,
      isDrawing: false,
      hideDraw: false,
      hideParcelList: false,
    });
    syncLocationActionState();
    refreshSavedParcelStyles();
    if (!options.silent) {
      window.MapUi.showLocationMessage("");
    }
  }

  async function startSavedBoundaryEdit(parcel) {
    if (!parcel || !parcel.id) {
      return;
    }
    if (savedBoundaryEditState) {
      window.MapUi.showLocationMessage("กำลังแก้ไขขอบเขตแปลงอยู่ กรุณาบันทึกหรือยกเลิกก่อน");
      return;
    }
    if (editingTemporaryParcelId || isParcelDrawingActive) {
      window.MapUi.showLocationMessage(window.MapUi.text.parcelEditLocked);
      return;
    }

    savedBoundaryEditState = {
      parcelId: parcel.id,
      originalParcel: null,
      originalGeometryType: null,
      layers: [],
      isSaving: false,
      isStarting: true,
    };
    clearPendingPointSelectionForParcelEdit();
    syncSavedBoundaryEditControls(false);
    window.MapParcelManagement.closeMyParcelsSheet();
    window.MapUi.closeCurrentResultPanel();

    try {
      const detail = await getOwnedParcelDetail(parcel);
      const state = savedBoundaryEditState;
      if (!state || state.parcelId !== parcel.id) {
        return;
      }
      if (!window.MapParcelState.isValidGeoJsonGeometry(detail?.geometry)) {
        throw new Error("ไม่สามารถแก้ไขขอบเขตแปลงนี้ได้");
      }

      selectSavedParcelLayer(detail);
      focusSavedParcelLayer(detail);
      savedBoundaryEditLayers.clearLayers();

      const editLayers = createSavedBoundaryEditLayers(detail.geometry, detail.id);
      if (editLayers.length === 0) {
        throw new Error("Leaflet Draw editing is unavailable for this parcel geometry");
      }
      state.originalParcel = detail;
      state.originalGeometryType = detail.geometry.type;
      state.layers = editLayers;
      state.isStarting = false;
      editLayers.forEach((editLayer) => savedBoundaryEditLayers.addLayer(editLayer));
      editLayers.forEach(enableSavedBoundaryEditing);
      syncSavedBoundaryEditControls(false);
      window.MapUi.showLocationMessage(
        `กำลังแก้ไขขอบเขต: ${getSavedBoundaryEditParcelName(detail)} - ลากจุดมุมเพื่อปรับขอบเขตแปลง`,
      );
    } catch (error) {
      finishSavedBoundaryEdit({ silent: true });
      window.MapUi.showLocationMessage(getSavedBoundaryEditErrorMessage(error));
    }
  }

  async function saveSavedBoundaryEdit() {
    const state = savedBoundaryEditState;
    if (!state || state.isSaving) {
      return;
    }

    const geometry = getGeometryFromEditLayers(state.layers, state.originalGeometryType);
    if (!window.MapParcelState.isValidGeoJsonGeometry(geometry)) {
      window.MapUi.showLocationMessage("ขอบเขตแปลงไม่ถูกต้อง กรุณาปรับขอบเขตใหม่");
      return;
    }

    state.isSaving = true;
    syncSavedBoundaryEditControls(true);

    let savedParcel;
    try {
      const result = await window.MapApi.updateMyParcel(state.parcelId, { geometry });
      const updatedParcel = result.parcel;
      if (!updatedParcel || updatedParcel.id !== state.parcelId) {
        throw new Error("ไม่สามารถบันทึกขอบเขตแปลงได้");
      }

      handleSavedParcelUpdated(updatedParcel);
      selectSavedParcelLayer(updatedParcel);
      finishSavedBoundaryEdit({ silent: true });
      savedParcel = updatedParcel;
    } catch (error) {
      if (savedBoundaryEditState === state) {
        state.isSaving = false;
        syncSavedBoundaryEditControls(false);
        window.MapUi.showLocationMessage(getSavedBoundaryEditErrorMessage(error));
      }
      return;
    }
    await analyzeSavedParcel(savedParcel);
  }

  function cancelSavedBoundaryEdit(options = {}) {
    if (!savedBoundaryEditState) {
      return;
    }
    finishSavedBoundaryEdit(options);
  }

  async function saveTemporaryParcel(parcelId, profileUserId, onProgress = () => {}) {
    const parcel = temporaryParcels.get(parcelId);
    if (!parcel) throw new Error("ไม่พบแปลงชั่วคราว");
    const receipt = await window.MapParcelOutboxActions.enqueueDraft(parcel, {profileUserId, onProgress});
    // The durable commit is the release boundary. Remote work uses only the stored snapshot.
    parcel.photos?.forEach(photo => URL.revokeObjectURL(photo.previewUrl));
    parcel.photos = [];
    temporaryParcelLayers.removeLayer(parcel.layer);
    temporaryParcels.delete(parcel.id);
    if (selectedTemporaryParcelId === parcel.id) selectedTemporaryParcelId = null;
    if (currentDetailParcelId === parcel.id) window.MapUi.closeCurrentResultPanel();
    refreshTemporaryParcelList();
    renderTemporaryParcelSaveAction(null);
    const outcome = await receipt.completion;
    if (outcome.kind === "local") return {
      localOnly: true,
      message: `เก็บข้อมูลแปลงและรูปภาพ ${receipt.photoCount} รูปไว้ในเครื่องแล้ว จะส่งต่ออัตโนมัติเมื่อเชื่อมต่อและยืนยันบัญชีได้`,
      saveSummary: {localOnly:true,parcelSaved:false,parcelName:parcel.name,total:receipt.photoCount,succeeded:0},
    };
    const saveSummary = {...outcome.saveSummary};
    if (saveSummary.parcelSaved && outcome.parcel?.id) {
      try {
        const detail = (await window.MapApi.getMyParcel(outcome.parcel.id)).parcel;
        if (detail?.id !== outcome.parcel.id) throw new Error("Invalid parcel detail");
        saveSummary.parcelName = detail.parcelName;
        window.MapUserProfile.remember(detail);
        window.MapParcelManagement.upsertCachedParcel(detail);
      } catch {
        window.MapUi.showLocationMessage("บันทึกแปลงแล้ว แต่โหลดรายละเอียดไม่สำเร็จ กรุณาเปิดรายการอีกครั้ง");
      }
    }
    return {parcel:outcome.parcel,saveSummary,
      needsAttention: !saveSummary.parcelSaved,
      partialSuccess: saveSummary.parcelSaved === true && outcome.kind !== "complete",
      message: outcome.kind === "complete" ? "บันทึกข้อมูลแปลงและรูปภาพเรียบร้อยแล้ว"
        : "เก็บข้อมูลไว้ในเครื่องแล้ว แต่ยังส่งไม่ครบ กรุณาตรวจสอบรายการรอบันทึก",
    };
  }

  function getCompletedTemporaryParcels() {
    return [...temporaryParcels.values()].sort((left, right) => left.createdAt - right.createdAt);
  }

  function getParcelStatusText(parcel) {
    if (window.MapParcelState.ensurePersistenceState(parcel).saveState === "saved") {
      return `${window.MapFormatters.formatThaiLandArea(parcel.areaSquareMeters)} - บันทึกแล้ว`;
    }
    if (parcel.analysisStatus === "loading") {
      return window.MapUi.text.parcelLoading;
    }
    if (parcel.analysisStatus === "error") {
      return window.MapUi.text.parcelAnalyzeError;
    }
    if (parcel.analysisStatus === "stale") {
      return `${window.MapFormatters.formatThaiLandArea(parcel.areaSquareMeters)} - ต้องวิเคราะห์ใหม่`;
    }
    if (parcel.analysis && parcel.analysis.parcel) {
      return window.MapFormatters.formatThaiLandArea(parcel.analysis.parcel.areaSquareMeters);
    }
    if (Number.isFinite(parcel.areaSquareMeters)) {
      return window.MapFormatters.formatThaiLandArea(parcel.areaSquareMeters);
    }
    return window.MapUi.text.notEvaluated;
  }

  function getParcelListData() {
    return getCompletedTemporaryParcels()
      .map((parcel) => ({
        id: parcel.id,
        name: parcel.name,
        statusText: getParcelStatusText(parcel),
        isSelected: parcel.id === selectedTemporaryParcelId,
      }));
  }

  function refreshTemporaryParcelList() {
    window.MapUi.renderTemporaryParcelList(getParcelListData(), {
      onSelect: selectTemporaryParcelFromList,
      onFocus: focusTemporaryParcel,
      onRename: renameTemporaryParcel,
      onEditDetails: editTemporaryParcelDetails,
      onEdit: startTemporaryParcelEdit,
      onRetry: retryTemporaryParcelAnalysis,
      onDelete: deleteTemporaryParcel,
    });
  }

  function applyParcelStyle(parcel) {
    if (!parcel || !parcel.layer) {
      return;
    }

    parcel.layer.setStyle(
      parcel.id === selectedTemporaryParcelId
        ? TEMPORARY_PARCEL_SELECTED_STYLE
        : TEMPORARY_PARCEL_STYLE,
    );
  }

  function refreshParcelStyles() {
    temporaryParcels.forEach((parcel) => applyParcelStyle(parcel));
  }

  function geometryToLayerGeometry(geometry) {
    const geoJsonLayer = L.geoJSON({
      type: "Feature",
      geometry,
      properties: {},
    });
    const layer = geoJsonLayer.getLayers()[0];
    return layer ? layer.getLatLngs() : [];
  }

  function getOuterLatLngRing(latLngs) {
    if (!Array.isArray(latLngs) || latLngs.length === 0) {
      return [];
    }
    if (latLngs[0] && Number.isFinite(latLngs[0].lat) && Number.isFinite(latLngs[0].lng)) {
      return latLngs;
    }
    return getOuterLatLngRing(latLngs[0]);
  }

  function calculateParcelAreaSquareMeters(layer) {
    if (!layer || !L.GeometryUtil || typeof L.GeometryUtil.geodesicArea !== "function") {
      return null;
    }

    const ring = getOuterLatLngRing(layer.getLatLngs());
    if (ring.length < 3) {
      return null;
    }

    return L.GeometryUtil.geodesicArea(ring);
  }

  function bindTemporaryParcelEvents(parcel) {
    parcel.layer.on("click", () => {
      selectTemporaryParcel(parcel.id);
    });
  }

  function buildTemporaryParcelPopup(parcel) {
    if (parcel.analysisStatus !== "success" || !parcel.analysis) {
      return window.MapUi.createParcelPopupContent({
        ...parcel,
        analysis: {
          name: parcel.name || "แปลงใหม่",
          parcel: {
            areaSquareMeters: parcel.areaSquareMeters,
            areaRai: null,
          },
          riceLandSuitability: {},
          maizeLandSuitability: {},
        },
      }, {
        onOpenDetails: openTemporaryParcelDetails,
      });
    }

    return window.MapUi.createParcelPopupContent(parcel, {
      onOpenDetails: openTemporaryParcelDetails,
    });
  }

  function updateTemporaryParcelPopup(parcel, openPopup) {
    if (drawingCoordinateParcelId === parcel.id && drawingCoordinateVisible) {
      const representative = parcel.analysis?.representativePoint;
      showDrawingCoordinate(representative
        ? { lat: representative.latitude, lng: representative.longitude }
        : window.MapDrawingTools.interiorPoint(getOuterLatLngRing(parcel.layer.getLatLngs())));
    }
    parcel.layer.bindPopup(buildTemporaryParcelPopup(parcel));
    if (openPopup) {
      parcel.layer.openPopup();
    }
  }

  function openParcelPopup(parcel) {
    closeResultPopup();
    updateTemporaryParcelPopup(parcel, true);
  }

  function selectTemporaryParcel(parcelId) {
    if (drawingCoordinateParcelId && drawingCoordinateParcelId !== parcelId) clearDrawingCoordinate();
    const parcel = temporaryParcels.get(parcelId);
    if (!parcel) {
      return;
    }

    selectedTemporaryParcelId = parcelId;
    refreshParcelStyles();
    refreshTemporaryParcelList();
    openParcelPopup(parcel);
  }

  function selectTemporaryParcelFromList(parcelId) {
    const parcel = temporaryParcels.get(parcelId);
    if (!parcel) {
      return;
    }

    selectTemporaryParcel(parcelId);
    appMap.panTo(parcel.layer.getBounds().getCenter());
  }

  function openTemporaryParcelDetails(parcelId) {
    const parcel = temporaryParcels.get(parcelId);
    if (!parcel || currentDraftFormParcelId) return;
    parcel.layer?.closePopup?.();
    openTemporaryParcelForm(parcelId);
  }

  function focusTemporaryParcel(parcelId) {
    const parcel = temporaryParcels.get(parcelId);
    if (!parcel) {
      return;
    }

    appMap.fitBounds(parcel.layer.getBounds(), {
      padding: [24, 24],
      maxZoom: 18,
    });
    openParcelPopup(parcel);
  }

  async function renameTemporaryParcel(parcelId) {
    const parcel = temporaryParcels.get(parcelId);
    if (!parcel) {
      return;
    }

    const nextName = await window.MapUi.promptParcelName({
      title: "เปลี่ยนชื่อพื้นที่แปลง",
      initialValue: parcel.name,
      confirmText: "บันทึกชื่อ",
    });

    if (!nextName) {
      return;
    }

    parcel.name = nextName.trim();
    if (parcel.analysis && parcel.analysis.name) {
      parcel.analysis.name = parcel.name;
    }
    updateTemporaryParcelPopup(parcel, false);
    refreshTemporaryParcelList();
  }

  async function openTemporaryParcelForm(parcelId) {
    const parcel = temporaryParcels.get(parcelId);
    if (!parcel || currentDraftFormParcelId) return;
    currentDraftFormParcelId = parcelId;
    if (!parcel.draftProfileUserId) {
      const verified = window.MapUserProfile.getVerifiedSnapshot();
      if (verified?.complete) parcel.draftProfileUserId = verified.userId;
    }
    try {
      await window.MapUi.promptParcelName({
      title: "เพิ่มข้อมูลแปลง",
      initialValue: parcel.name,
      initialDetails: parcel,
      confirmText: "บันทึกแปลง",
      allowPhotos: true,
      onCancel: async (details) => {
        const confirmed = await window.MapUi.confirmAction({
          title: parcel.savedParcelId ? "ปิดรายละเอียดแปลง?" : "ทิ้งร่างแปลง?",
          destructive: !parcel.savedParcelId,
          message: parcel.savedParcelId
            ? "ข้อมูลแปลงถูกบันทึกแล้ว การปิดหน้านี้จะไม่ลบแปลงที่บันทึก แต่จะทิ้งรูปและข้อมูลที่ยังไม่บันทึก"
            : "ทิ้งขอบเขต รายละเอียด และรูปภาพที่ยังไม่บันทึกใช่หรือไม่",
          continueText: "กรอกต่อ",
          confirmText: parcel.savedParcelId ? "ปิดรายละเอียด" : "ทิ้งร่าง",
        });
        if (!confirmed) return false;
        Object.assign(parcel, details);
        await deleteTemporaryParcel(parcelId, { confirmed: true, fromDetailsForm: true });
        return true;
      },
      onSubmit: async (details, onProgress) => {
        Object.assign(parcel, details);
        refreshTemporaryParcelList();
        return saveTemporaryParcel(parcelId, parcel.draftProfileUserId, onProgress);
      },
    });
    } finally {
      currentDraftFormParcelId = null;
    }
  }

  async function editTemporaryParcelDetails(parcelId) {
    const parcel = temporaryParcels.get(parcelId);
    if (!parcel || parcel.savedParcelId) return;
    const details = await window.MapUi.promptParcelName({
      title: "รายละเอียดแปลง",
      initialValue: parcel.name,
      initialDetails: parcel,
      confirmText: "บันทึกรายละเอียด",
      allowPhotos: true,
    });
    if (!details) return;
    Object.assign(parcel, { name: details.name, photos: details.photos, cropType: details.cropType,
      riceVariety: details.riceVariety, plantingDate: details.plantingDate, note: details.note,
      waterSources: details.waterSources, waterSourceOther: details.waterSourceOther,
      recorderRole: details.recorderRole, landownerFirstName: details.landownerFirstName, landownerLastName: details.landownerLastName });
    if (parcel.analysis) parcel.analysis.name = parcel.name;
    updateTemporaryParcelPopup(parcel, false);
    refreshTemporaryParcelList();
    renderOpenParcelDetailIfCurrent(parcel);
  }

  async function analyzeTemporaryParcel(parcelId) {
    const parcel = temporaryParcels.get(parcelId);
    if (!parcel) {
      return;
    }

    if (parcel.requestController) {
      parcel.requestController.abort();
    }

    const requestController = new AbortController();
    let didTimeout = false;
    const timeoutId = window.setTimeout(() => {
      didTimeout = true;
      requestController.abort();
    }, POLYGON_ANALYSIS_TIMEOUT_MS);

    parcel.geometry = parcel.layer.toGeoJSON().geometry;
    parcel.areaSquareMeters = calculateParcelAreaSquareMeters(parcel.layer);
    parcel.analysis = null;
    parcel.analysisError = null;
    parcel.analysisStatus = "loading";
    const analysisToken = window.MapParcelState.markAnalysisStarted(parcel);
    parcel.requestController = requestController;
    refreshTemporaryParcelList();

    try {
      const analysis = await window.MapApi.analyzePolygonArea(
        {
          name: parcel.name || "แปลงใหม่",
          geometry: parcel.geometry,
        },
        { signal: requestController.signal },
      );

      if (parcel.requestController !== requestController) {
        return;
      }

      if (window.MapParcelState.markAnalysisSucceeded(parcel, analysisToken, parcel.geometry)) {
        parcel.analysis = analysis;
        parcel.analysisStatus = "success";
        parcel.analysisError = null;
      }
    } catch (error) {
      if (parcel.requestController !== requestController) {
        return;
      }

      if (error.name === "AbortError") {
        if (didTimeout) {
          parcel.analysisStatus = "error";
          parcel.analysisError = "วิเคราะห์ไม่สำเร็จ กรุณาลองใหม่";
          return;
        }
        return;
      }

      parcel.analysisStatus = "error";
      parcel.analysisError = error.message || window.MapUi.text.parcelAnalyzeError;
      window.MapParcelState.markAnalysisStale(parcel);
    } finally {
      window.clearTimeout(timeoutId);
      if (parcel.requestController === requestController) {
        parcel.requestController = null;
        updateTemporaryParcelPopup(parcel, selectedTemporaryParcelId === parcelId);
        refreshTemporaryParcelList();
        renderOpenParcelDetailIfCurrent(parcel);
      }
    }
  }

  function registerTemporaryParcel(layer, details) {
    const parcelId = createFrontendId();
    const parcel = {
      id: parcelId,
      name: details.name,
      photos: details.photos,
      cropType: details.cropType,
      riceVariety: details.riceVariety,
      plantingDate: details.plantingDate,
      note: details.note,
      recorderRole: details.recorderRole, landownerFirstName: details.landownerFirstName, landownerLastName: details.landownerLastName,
      waterSources: details.waterSources || [],
      waterSourceOther: details.waterSourceOther || null,
      layer,
      geometry: layer.toGeoJSON().geometry,
      analysis: null,
      analysisStatus: "idle",
      analysisError: null,
      areaSquareMeters: calculateParcelAreaSquareMeters(layer),
      requestController: null,
      createdAt: Date.now(),
    };
    window.MapParcelState.ensurePersistenceState(parcel);

    temporaryParcels.set(parcelId, parcel);
    temporaryParcelLayers.addLayer(layer);
    bindTemporaryParcelEvents(parcel);
    updateTemporaryParcelPopup(parcel, false);
    refreshTemporaryParcelList();
    selectedTemporaryParcelId = parcelId;
    refreshParcelStyles();
    return parcel;
  }

  function startTemporaryParcelEdit(parcelId) {
    const parcel = temporaryParcels.get(parcelId);
    if (!parcel || isParcelInteractionLocked()) {
      return;
    }
    if (drawingCoordinateParcelId === parcelId) clearDrawingCoordinate();

    window.MapUi.closeTemporaryParcelPanel();
    appMap.fitBounds(parcel.layer.getBounds(), {
      paddingTopLeft: [20, 100],
      paddingBottomRight: [20, 140],
      maxZoom: 18,
    });
    editingTemporaryParcelId = parcelId;
    editingOriginalGeometry = cloneGeometry(parcel.layer.toGeoJSON().geometry);
    parcel.layer.editing.enable();
    selectedTemporaryParcelId = parcelId;
    refreshParcelStyles();
    refreshTemporaryParcelList();
    window.MapUi.closeCurrentResultPanel();
    window.MapUi.setParcelControlState({
      isEditing: true,
      drawDisabled: true,
    });
    syncLocationActionState();
  }

  async function saveTemporaryParcelEdit() {
    if (!editingTemporaryParcelId) {
      return;
    }

    const parcel = temporaryParcels.get(editingTemporaryParcelId);
    if (!parcel) {
      editingTemporaryParcelId = null;
      editingOriginalGeometry = null;
      syncLocationActionState();
      return;
    }

    parcel.layer.editing.disable();
    parcel.geometry = parcel.layer.toGeoJSON().geometry;
    parcel.areaSquareMeters = calculateParcelAreaSquareMeters(parcel.layer);
    parcel.analysis = null;
    parcel.analysisError = null;
    window.MapParcelState.markGeometryChanged(parcel);
    updateTemporaryParcelPopup(parcel, false);
    editingTemporaryParcelId = null;
    editingOriginalGeometry = null;
    window.MapUi.setParcelControlState({
      isEditing: false,
      drawDisabled: false,
    });
    syncLocationActionState();
    refreshTemporaryParcelList();
    refreshParcelStyles();
    window.MapUi.closeCurrentResultPanel();
    await analyzeTemporaryParcel(parcel.id);
  }

  function cancelTemporaryParcelEdit() {
    if (!editingTemporaryParcelId) {
      return;
    }

    const parcel = temporaryParcels.get(editingTemporaryParcelId);
    if (parcel) {
      parcel.layer.editing.disable();
      if (editingOriginalGeometry) {
        parcel.layer.setLatLngs(geometryToLayerGeometry(editingOriginalGeometry));
      }
    }

    editingTemporaryParcelId = null;
    editingOriginalGeometry = null;
    window.MapUi.setParcelControlState({
      isEditing: false,
      drawDisabled: false,
    });
    syncLocationActionState();
    refreshParcelStyles();
    refreshTemporaryParcelList();
  }

  async function retryTemporaryParcelAnalysis(parcelId) {
    const parcel = temporaryParcels.get(parcelId);
    if (!parcel) {
      return;
    }

    selectedTemporaryParcelId = parcelId;
    refreshParcelStyles();
    refreshTemporaryParcelList();
    window.MapUi.closeCurrentResultPanel();
    await analyzeTemporaryParcel(parcelId);
  }

  async function deleteTemporaryParcel(parcelId, options = {}) {
    const parcel = temporaryParcels.get(parcelId);
    if (!parcel || pendingTemporaryDeletes.has(parcelId)) {
      return;
    }

    pendingTemporaryDeletes.add(parcelId);
    let shouldDelete;
    try {
      shouldDelete = options.confirmed === true || await window.MapUi.confirmAction({
        title: "ลบร่างแปลง?",
        message: `ลบ ${parcel.name || "แปลงใหม่"} และข้อมูลที่ยังไม่บันทึกใช่หรือไม่`,
        continueText: "เก็บร่างไว้",
        confirmText: "ลบร่างแปลง",
      });
    } finally {
      pendingTemporaryDeletes.delete(parcelId);
    }
    if (!shouldDelete) {
      return;
    }
    if ((!options.fromDetailsForm && currentDraftFormParcelId === parcelId) || !temporaryParcels.has(parcelId)) return;

    if (parcel.requestController) {
      parcel.requestController.abort();
    }
    parcel.photos?.forEach((photo) => URL.revokeObjectURL(photo.previewUrl));

    if (editingTemporaryParcelId === parcelId) {
      editingTemporaryParcelId = null;
      editingOriginalGeometry = null;
      window.MapUi.setParcelControlState({
        isEditing: false,
        drawDisabled: false,
      });
    }

    temporaryParcelLayers.removeLayer(parcel.layer);
    temporaryParcels.delete(parcelId);
    if (drawingCoordinateParcelId === parcelId) clearDrawingCoordinate();

    if (selectedTemporaryParcelId === parcelId) {
      selectedTemporaryParcelId = null;
    }

    if (currentDetailParcelId === parcelId) {
      window.MapUi.closeCurrentResultPanel();
    }

    if (temporaryParcels.size === 0) {
      window.MapUi.closeCurrentResultPanel();
    }

    refreshTemporaryParcelList();
    refreshParcelStyles();
    syncLocationActionState();
    renderTemporaryParcelSaveAction(null);
  }

  function applyLeafletDrawThaiText() {
    if (!L.drawLocal || !L.drawLocal.draw) {
      return;
    }

    L.drawLocal.draw.toolbar.actions = {
      title: "ยกเลิกการวาด",
      text: "ยกเลิก",
    };
    L.drawLocal.draw.toolbar.finish = {
      title: "ปิดพื้นที่แปลง",
      text: "เสร็จสิ้น",
    };
    L.drawLocal.draw.toolbar.undo = {
      title: "ลบจุดล่าสุด",
      text: "ลบจุดล่าสุด",
    };
    L.drawLocal.draw.handlers.polygon = {
      tooltip: {
        start: "คลิกบนแผนที่เพื่อเริ่มวาดขอบเขตแปลง",
        cont: "คลิกเพื่อเพิ่มจุดขอบเขต",
        end: "คลิกจุดแรกเพื่อปิดพื้นที่แปลง กด Esc หรือกดปุ่มยกเลิกการวาดเพื่อยกเลิก",
      },
    };
  }

  function resetParcelDrawingState() {
    isParcelDrawingActive = false;
    drawingSnapPoint = null;
    clearDrawingMeasures();
    mobileParcelDrawingVertexCount = 0;
    syncLocationActionState();
    window.MapUi.setParcelControlState({
      isEditing: Boolean(editingTemporaryParcelId),
      drawDisabled: Boolean(editingTemporaryParcelId),
      isDrawing: false,
      drawingVertexCount: 0,
      drawingAreaRai: null,
    });
  }

  function getActiveParcelDrawVertexCount() {
    if (Array.isArray(parcelDrawHandler?._markers)) {
      return parcelDrawHandler._markers.length;
    }
    return mobileParcelDrawingVertexCount;
  }

  function getActiveParcelDrawAreaRai() {
    if (
      getActiveParcelDrawVertexCount() < 3
      || !parcelDrawHandler?._poly
      || typeof parcelDrawHandler._poly.getLatLngs !== "function"
      || !L.GeometryUtil
      || typeof L.GeometryUtil.geodesicArea !== "function"
    ) {
      return null;
    }

    const latLngs = parcelDrawHandler._poly.getLatLngs();
    if (!Array.isArray(latLngs) || latLngs.length < 3) {
      return null;
    }
    const areaSquareMeters = Number(L.GeometryUtil.geodesicArea(latLngs));
    return Number.isFinite(areaSquareMeters) && areaSquareMeters >= 0
      ? areaSquareMeters / 1600
      : null;
  }

  function syncActiveParcelDrawingUi() {
    mobileParcelDrawingVertexCount = getActiveParcelDrawVertexCount();
    window.MapUi.setParcelControlState({
      isEditing: false,
      drawDisabled: false,
      isDrawing: isParcelDrawingActive,
      drawingVertexCount: mobileParcelDrawingVertexCount,
      drawingAreaRai: getActiveParcelDrawAreaRai(),
      drawingSnapped: Boolean(drawingSnapPoint),
      drawingCoordinateVisible,
    });
    refreshDrawingMeasures();
  }

  function getDrawingPoints() {
    return (parcelDrawHandler?._markers || []).map((marker) => marker.getLatLng());
  }

  function clearDrawingMeasures() {
    if (drawingMeasureFrame !== null) window.cancelAnimationFrame(drawingMeasureFrame);
    drawingMeasureFrame = null;
    drawingMeasureLayers?.clearLayers();
  }

  function clearDrawingCoordinate() {
    if (drawingCoordinateMarker) appMap.removeLayer(drawingCoordinateMarker);
    drawingCoordinateMarker = null;
    drawingCoordinateParcelId = null;
  }

  function showDrawingCoordinate(point) {
    if (!point || !drawingCoordinateVisible) return;
    if (!drawingCoordinateMarker) {
      drawingCoordinateMarker = L.marker(point, { interactive: false, keyboard: false,
        icon: L.divIcon({ className: "parcel-coordinate-pin", html: '<span aria-hidden="true">●</span>',
          iconSize: [20, 20], iconAnchor: [10, 10] }) }).addTo(appMap);
      drawingCoordinateMarker.bindTooltip("", { permanent: true, direction: "top", offset: [0, -12],
        className: "parcel-draw-coordinate" });
    }
    drawingCoordinateMarker.setLatLng(point);
    drawingCoordinateMarker.setTooltipContent(window.MapFormatters.formatRepresentativePoint({
      latitude: point.lat, longitude: point.lng,
    }));
  }

  function toggleDrawingCoordinate() {
    drawingCoordinateVisible = !drawingCoordinateVisible;
    if (!drawingCoordinateVisible) clearDrawingCoordinate();
    else showDrawingCoordinate(drawingSnapPoint || getDrawingTarget());
    syncActiveParcelDrawingUi();
  }

  function addDrawingDistance(a, b, preview = false) {
    const distance = appMap.distance(a, b);
    const point = L.latLng((a.lat + b.lat) / 2, (a.lng + b.lng) / 2);
    if (!preview) L.marker(point, { interactive: false, keyboard: false,
      icon: L.divIcon({ className: "parcel-draw-distance", html: `${distance.toLocaleString("th-TH", {
        maximumFractionDigits: 2,
      })} ม.`, iconSize: [86, 22], iconAnchor: [43, 11] }) }).addTo(drawingMeasureLayers);
    if (preview) L.polyline([a, b], { interactive: false, color: "#ffffff", weight: 2,
      dashArray: "5 6" }).addTo(drawingMeasureLayers);
  }

  function getDrawingTarget() {
    const reticle = document.querySelector?.(".mobile-parcel-draw-reticle")?.getBoundingClientRect();
    const container = appMap.getContainer?.().getBoundingClientRect();
    if (reticle?.width && reticle.height && container) {
      return appMap.containerPointToLatLng([
        reticle.left + reticle.width / 2 - container.left,
        reticle.top + reticle.height / 2 - container.top,
      ]);
    }
    return appMap.getCenter();
  }

  function refreshDrawingMeasures() {
    if (drawingMapZooming || !drawingMeasureLayers || !isParcelDrawingActive || !window.MapUi.isMobileLayout()) return;
    drawingMeasureLayers.clearLayers();
    const points = getDrawingPoints();
    const center = drawingSnapPoint || getDrawingTarget();
    for (let i = 1; i < points.length; i++) addDrawingDistance(points[i - 1], points[i]);
    if (points.length >= 3 && !drawingSnapPoint) {
      addDrawingDistance(points.at(-1), points[0]);
      L.polyline([points.at(-1), points[0]], { interactive: false, color: "#0f766e",
        weight: 2, dashArray: "3 6" }).addTo(drawingMeasureLayers);
    }
    if (points.length) addDrawingDistance(points.at(-1), center, true);
    window.MapUi.setDrawingPreview?.({
      distance: points.length ? appMap.distance(points.at(-1), center) : null,
      snapped: Boolean(drawingSnapPoint),
    });
  }

  function scheduleDrawingMeasures() {
    if (drawingMapZooming || !isParcelDrawingActive || drawingMeasureFrame !== null) return;
    drawingMeasureFrame = window.requestAnimationFrame(() => {
      drawingMeasureFrame = null;
      refreshDrawingMeasures();
    });
  }

  function snapDrawingToFirst() {
    if (drawingMapZooming || !isParcelDrawingActive || !window.MapUi.isMobileLayout()) return;
    const target = getDrawingTarget();
    drawingSnapPoint = window.MapDrawingTools.snapFirst(appMap, getDrawingPoints(), target);
    if (drawingSnapPoint) {
      const firstPixel = appMap.latLngToContainerPoint(drawingSnapPoint);
      const targetPixel = appMap.latLngToContainerPoint(target);
      const dx = firstPixel.x - targetPixel.x, dy = firstPixel.y - targetPixel.y;
      if (Math.hypot(dx, dy) >= 1) appMap.panBy([dx, dy], { animate: false });
    }
    syncActiveParcelDrawingUi();
  }

  function suspendDirectMobileParcelPlacement() {
    if (!window.MapUi.isMobileLayout() || !parcelDrawHandler || !appMap) {
      return;
    }

    const mouseMarker = parcelDrawHandler._mouseMarker;
    if (mouseMarker && typeof mouseMarker.off === "function") {
      mouseMarker
        .off("mousedown", parcelDrawHandler._onMouseDown, parcelDrawHandler)
        .off("mouseup", parcelDrawHandler._onMouseUp, parcelDrawHandler);
    }
    if (typeof appMap.off === "function") {
      appMap
        .off("mouseup", parcelDrawHandler._onMouseUp, parcelDrawHandler)
        .off("touchstart", parcelDrawHandler._onTouch, parcelDrawHandler)
        .off("click", parcelDrawHandler._onTouch, parcelDrawHandler);
    }
    parcelDrawHandler._mouseDownOrigin = null;
  }

  function addMobileParcelVertex() {
    if (
      !isParcelDrawingActive
      || !window.MapUi.isMobileLayout()
      || !parcelDrawHandler
      || typeof parcelDrawHandler.addVertex !== "function"
      || !appMap
      || typeof appMap.getCenter !== "function"
    ) {
      return;
    }

    const center = getDrawingTarget();
    if (
      !center
      || !Number.isFinite(Number(center.lat))
      || !Number.isFinite(Number(center.lng))
    ) {
      return;
    }

    if (drawingSnapPoint) {
      window.MapUi.showMapNotice(getActiveParcelDrawVertexCount() >= 4
        ? "กดเสร็จสิ้นเพื่อปิดแปลง" : "จุดนี้มีอยู่แล้ว กรุณาเลื่อนไปเพิ่มจุดใหม่ให้ครบอย่างน้อย 4 จุด");
      return;
    }
    parcelDrawHandler.addVertex(center);
    syncActiveParcelDrawingUi();
  }

  function removeOnlyMobileParcelVertex() {
    const markers = parcelDrawHandler?._markers;
    const poly = parcelDrawHandler?._poly;
    const markerGroup = parcelDrawHandler?._markerGroup;
    if (
      !Array.isArray(markers)
      || markers.length !== 1
      || !poly
      || typeof poly.getLatLngs !== "function"
      || typeof poly.setLatLngs !== "function"
      || !markerGroup
      || typeof markerGroup.removeLayer !== "function"
    ) {
      return false;
    }

    const marker = markers.pop();
    poly.setLatLngs([]);
    markerGroup.removeLayer(marker);
    if (typeof poly.redraw === "function") {
      poly.redraw();
    }
    if (typeof parcelDrawHandler._clearGuides === "function") {
      parcelDrawHandler._clearGuides();
    }
    if (typeof parcelDrawHandler._updateTooltip === "function") {
      parcelDrawHandler._updateTooltip();
    }
    if (appMap && typeof appMap.fire === "function" && L.Draw?.Event?.DRAWVERTEX) {
      appMap.fire(L.Draw.Event.DRAWVERTEX, { layers: markerGroup });
    }
    return true;
  }

  function undoMobileParcelVertex() {
    if (
      !isParcelDrawingActive
      || !window.MapUi.isMobileLayout()
      || !parcelDrawHandler
    ) {
      return;
    }

    const vertexCount = getActiveParcelDrawVertexCount();
    drawingSnapPoint = null;
    if (vertexCount > 1 && typeof parcelDrawHandler.deleteLastVertex === "function") {
      parcelDrawHandler.deleteLastVertex();
    } else if (vertexCount === 1) {
      removeOnlyMobileParcelVertex();
    }
    syncActiveParcelDrawingUi();
  }

  function finishMobileParcelDrawing() {
    if (
      !isParcelDrawingActive
      || !window.MapUi.isMobileLayout()
      || !parcelDrawHandler
      || typeof parcelDrawHandler.completeShape !== "function"
    ) {
      return;
    }
    if (!isActiveParcelShapeValid()) return;
    parcelDrawHandler.completeShape();
  }

  function isActiveParcelShapeValid() {
    const points = getDrawingPoints();
    const closingIntersects = points.length >= 3 &&
      parcelDrawHandler._poly?.newLatLngIntersects?.(points[0], true);
    if (window.MapDrawingTools.canFinish(points) && getActiveParcelDrawAreaRai() > 0 && !closingIntersects) return true;
    window.MapUi.showMapNotice("ขอบเขตแปลงไม่ถูกต้อง ต้องมีอย่างน้อย 4 จุดไม่ซ้ำ และเส้นต้องไม่ตัดกัน");
    return false;
  }

  async function confirmCancelMobileParcelDrawing() {
    if (!isParcelDrawingActive || drawingCancelPending) {
      return;
    }
    if (getActiveParcelDrawVertexCount() > 0) {
      drawingCancelPending = true;
      try {
        const confirmed = await window.MapUi.confirmAction({
          title: "ยกเลิกการวาดแปลง?",
          message: "จุดที่วาดไว้ทั้งหมดจะถูกลบ",
          continueText: "วาดต่อ",
          confirmText: "ยกเลิกการวาด",
        });
        if (!confirmed) return;
      } finally {
        drawingCancelPending = false;
      }
    }
    cancelParcelDrawing();
  }

  function cancelParcelDrawing() {
    if (!parcelDrawHandler || !isParcelDrawingActive) {
      return;
    }

    clearDrawingCoordinate();
    drawingCoordinateVisible = false;
    parcelDrawHandler.disable();
    resetParcelDrawingState();
  }

  function handleParcelDrawKeydown(event) {
    if (event.key !== "Escape" || !isParcelDrawingActive) {
      return;
    }

    event.preventDefault();
    confirmCancelMobileParcelDrawing();
  }

  async function handleDrawCreated(event) {
    if (!isParcelDrawingActive) return;
    resetParcelDrawingState();

    const layer = event.layer;
    layer.setStyle(TEMPORARY_PARCEL_STYLE);

    const area = calculateParcelAreaSquareMeters(layer);
    if (!Number.isFinite(area) || area <= 0) {
      window.MapUi.showMapNotice("ขอบเขตแปลงไม่ถูกต้อง กรุณาวาดใหม่");
      return;
    }
    const parcel = registerTemporaryParcel(layer, {
      name: "", photos: [], cropType: "rice", riceVariety: "", note: "",
      plantingDate: (() => {
        const today = new Date();
        return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
      })(),
    });
    drawingCoordinateVisible = true;
    drawingCoordinateParcelId = parcel.id;
    showDrawingCoordinate(window.MapDrawingTools.interiorPoint(getOuterLatLngRing(layer.getLatLngs())));
    await openTemporaryParcelForm(parcel.id);
  }

  function startParcelDrawing() {
    if (savedBoundaryEditState || editingTemporaryParcelId || !parcelDrawHandler) {
      return;
    }

    if (isParcelDrawingActive) {
      confirmCancelMobileParcelDrawing();
      return;
    }

    clearSavedParcelHighlight();
    startupLocationGuard.cancel();
    clearDrawingCoordinate();
    drawingCoordinateVisible = false;
    drawingSnapPoint = null;
    isParcelDrawingActive = true;
    mobileParcelDrawingVertexCount = 0;
    syncLocationActionState();
    window.MapUi.setParcelControlState({
      isEditing: false,
      drawDisabled: false,
      isDrawing: true,
      drawingVertexCount: 0,
      drawingAreaRai: null,
    });
    parcelDrawHandler.enable();
    suspendDirectMobileParcelPlacement();
    syncActiveParcelDrawingUi();
  }

  function initTemporaryParcels(map) {
    temporaryParcelLayers.addTo(map);
    drawingMeasureLayers = new L.FeatureGroup().addTo(map);
    applyLeafletDrawThaiText();
    parcelDrawHandler = new L.Draw.Polygon(map, {
      allowIntersection: false,
      repeatMode: false,
      shapeOptions: TEMPORARY_PARCEL_STYLE,
      drawError: { message: "ขอบเขตแปลงไม่ถูกต้อง กรุณาเพิ่มหรือปรับจุด" },
    });
    // Leaflet Draw checks vertex count, then disables drawing after draw:created.
    parcelDrawHandler._shapeIsValid = isActiveParcelShapeValid;
    // Mobile uses the reticle preview, not Leaflet Draw's mouse-position guide.
    const originalUpdateGuide = parcelDrawHandler._updateGuide;
    if (typeof originalUpdateGuide === "function") {
      parcelDrawHandler._updateGuide = function (...args) {
        if (window.MapUi.isMobileLayout()) {
          this._clearGuides();
          return;
        }
        return originalUpdateGuide.apply(this, args);
      };
    }
    const originalAddVertex = parcelDrawHandler.addVertex;
    parcelDrawHandler.addVertex = function (point) {
      if (getDrawingPoints().some((existing) => window.MapDrawingTools.samePoint(existing, point))) {
        window.MapUi.showMapNotice("จุดนี้มีอยู่แล้ว กรุณาเลือกจุดใหม่ หรือกดเสร็จสิ้น");
        return;
      }
      originalAddVertex.call(this, point);
      syncActiveParcelDrawingUi();
    };
    const originalFinishShape = parcelDrawHandler._finishShape;
    parcelDrawHandler._finishShape = function () {
      if (window.MapUi.isMobileLayout()) {
        window.MapUi.showMapNotice("กดปุ่มเสร็จสิ้นเพื่อยืนยันขอบเขตแปลง");
        return;
      }
      return originalFinishShape.call(this);
    };
    map.on(L.Draw.Event.DRAWVERTEX, () => { drawingSnapPoint = null; syncActiveParcelDrawingUi(); });
    map.on("move", scheduleDrawingMeasures);
    map.on("zoomstart", () => {
      drawingMapZooming = true;
      drawingSnapPoint = null;
      clearDrawingMeasures();
      if (isParcelDrawingActive) {
        parcelDrawHandler._clearGuides?.();
        window.MapUi.setDrawingPreview?.({ distance: null, snapped: false });
      }
    });
    map.on("movestart", () => {
      drawingSnapPoint = null;
      window.MapUi.setDrawingPreview?.({ distance: null, snapped: false });
    });
    map.on("moveend", snapDrawingToFirst);
    map.on("zoomend", () => {
      drawingMapZooming = false;
      if (!window.MapUi.isMobileLayout()) {
        clearDrawingMeasures();
        if (isParcelDrawingActive) clearDrawingCoordinate();
      } else if (isParcelDrawingActive) {
        snapDrawingToFirst();
      }
    });

    map.on(L.Draw.Event.CREATED, handleDrawCreated);
    map.on(L.Draw.Event.DRAWSTOP, () => {
      if (!editingTemporaryParcelId) {
        resetParcelDrawingState();
      }
    });

    document.removeEventListener("keydown", handleParcelDrawKeydown);
    document.addEventListener("keydown", handleParcelDrawKeydown);

    window.MapUi.addParcelDrawControl(map, {
      onDraw: startParcelDrawing,
      onCancelDraw: confirmCancelMobileParcelDrawing,
      onMobileAddVertex: addMobileParcelVertex,
      onMobileUndoVertex: undoMobileParcelVertex,
      onMobileFinish: finishMobileParcelDrawing,
      onToggleDrawingCoordinate: toggleDrawingCoordinate,
      onOpenSavedParcels: () => {
        if (window.MapParcelManagement) {
          window.MapParcelManagement.openMyParcelsSheet();
        }
      },
      onSaveEdit: () => {
        if (savedBoundaryEditState) {
          return saveSavedBoundaryEdit();
        }
        return saveTemporaryParcelEdit();
      },
      onCancelEdit: () => {
        if (savedBoundaryEditState) {
          return cancelSavedBoundaryEdit();
        }
        return cancelTemporaryParcelEdit();
      },
    });
    window.MapUi.setParcelControlState({
      isEditing: false,
      drawDisabled: false,
      isDrawing: false,
    });
    refreshTemporaryParcelList();
  }

  function initSavedParcels(map) {
    savedParcelLayers.addTo(map);
    savedBoundaryEditLayers.addTo(map);
    if (!window.MapParcelManagement) {
      return;
    }
    window.MapUi.setSavedParcelPanelActions?.({
      onDetails: (parcel) => analyzeSavedParcel(parcel, { reuseCachedResult: true }),
      onReturn: (parcel) => {
        window.MapUi.closeCurrentResultPanel();
        window.MapParcelManagement.openMyParcelsSheet({ focusParcelId: parcel.id });
      },
    });
    try {
      window.MapParcelManagement.init({
        onOpenParcel: (parcel) => openSavedParcel(parcel, { fitBounds: true }),
        onAnalyzeParcel: analyzeSavedParcel,
        onEditBoundary: startSavedBoundaryEdit,
        onParcelsLoaded: renderOwnedParcelLayers,
        onParcelUpdated: handleSavedParcelUpdated,
        onParcelDeleted: handleSavedParcelDeleted,
        onSavedParcelAvailabilityChange: (hasSavedParcels) => {
          if (
            window.MapUi &&
            typeof window.MapUi.setSavedParcelsControlVisible === "function"
          ) {
            window.MapUi.setSavedParcelsControlVisible(hasSavedParcels);
          }
        },
      });
      window.MapParcelManagement.setLiffReady(
        isLiffModeEnabled() && window.MapLiffMode && window.MapLiffMode.isReady(),
      );
    } catch (error) {
      reportSavedParcelStartupError(error);
    }
  }

  function scheduleFloodRecurrencePrefetch(map, overlayLayers) {
    if (
      !overlayLayers
      || typeof overlayLayers.prefetchFloodRecurrenceLayer !== "function"
    ) {
      return;
    }

    const startPrefetch = () => {
      overlayLayers.prefetchFloodRecurrenceLayer();
    };
    const scheduleIdle = () => {
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(startPrefetch, { timeout: 2000 });
        return;
      }
      window.setTimeout(startPrefetch, 750);
    };

    if (map && typeof map.whenReady === "function") {
      map.whenReady(scheduleIdle);
      return;
    }
    window.setTimeout(scheduleIdle, 0);
  }

  function initMap() {
    const mapConfig = window.AppConfig.map;
    const map = L.map("map", { trackResize: false }).setView(mapConfig.center, mapConfig.zoom);
    // Leaflet's own resize tracking is off: debounce and defer while a text field is focused.
    const resizeController = window.MapResize.createMapResizeController({
      invalidate: () => map.invalidateSize({ debounceMoveend: true }),
      isEditingText: () => window.MapResize.isTextEntryElement(document.activeElement),
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: (id) => window.clearTimeout(id),
    });
    window.addEventListener("resize", () => resizeController.onResize());
    window.addEventListener("orientationchange", () => resizeController.onOrientationChange());
    document.addEventListener("focusout", () => resizeController.onFocusOut(), { capture: true });
    window.MapResize.createKeyboardPad({ win: window, doc: document });
    const baseLayers = window.MapLayers.createBaseLayers();
    const overlayLayers = window.MapLayers.createOverlayLayers(map);

    appMap = map;
    map.on("dragstart zoomstart", () => startupLocationGuard.cancel());
    const mapContainer = map.getContainer?.();
    for (const event of ["pointerdown", "wheel", "keydown"]) {
      mapContainer?.addEventListener(event, () => startupLocationGuard.cancel(), { once: true, passive: true });
    }
    showFloodRasterPointDetail = typeof overlayLayers.showFloodRasterPointDetail === "function"
      ? overlayLayers.showFloodRasterPointDetail
      : null;
    baseLayers.googleSatellite.addTo(map);
    window.MapUi.addLayerControl(map, baseLayers, overlayLayers);
    window.MapUi.setupLocationPanel({
      onLocate: requestCurrentLocation,
      onConfirm: confirmSelectedLocation,
    });
    window.MapUi.setLineSummaryHandler(sendConfirmedPointSummaryToLine);
    syncLineSummaryButtonState();
    initSavedParcels(map);
    if (isLiffModeEnabled() || window.MapLiffMode?.isLocalDevCandidate?.()) {
      window.MapLiffMode.initialize()
        .then(async () => {
          if (window.MapLiffMode.isReady()) {
            await window.MapUserProfile.ensure();
            window.MapParcelOutboxActions.onChange((_state, event) => {
              if (event?.type === "settled" && event.result?.saveSummary?.parcelSaved) {
                window.MapParcelManagement.refreshSavedParcelsState().catch(() => {
                  window.MapUi.showLocationMessage("\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e41\u0e1b\u0e25\u0e07\u0e41\u0e25\u0e49\u0e27 \u0e41\u0e15\u0e48\u0e42\u0e2b\u0e25\u0e14\u0e23\u0e32\u0e22\u0e01\u0e32\u0e23\u0e44\u0e21\u0e48\u0e2a\u0e33\u0e40\u0e23\u0e47\u0e08");
                });
              }
            });
            window.MapParcelOutboxUi.mount({map,store:window.MapParcelOutboxStore,
              sync:window.MapParcelOutboxActions.getSync(),getCurrentUser:()=>{
                const state=window.MapParcelOutboxActions.getSync().getState();
                const profile=window.MapUserProfile.getVerifiedSnapshot();
                if (state.userId && profile?.userId && state.userId !== profile.userId) return null;
                return state.userId ? {userId:state.userId} : profile;
              }});
            window.MapParcelOutboxActions.start();
            window.MapSharedOutlines.start(map);
          }
          const liffReady = window.MapLiffMode && window.MapLiffMode.isReady();
          syncLocationActionState();
          if (window.MapParcelManagement) {
            window.MapParcelManagement.setLiffReady(liffReady);
          }
        })
        .catch(() => {
          if (window.MapParcelManagement) {
            window.MapParcelManagement.setLiffReady(false);
          }
          window.MapUi.showLocationMessage(getLiffUnavailableMessage());
          syncLocationActionState();
        });
    }
    window.MapUi.setResultPanelCloseHandler(clearParcelDetailPanelState);
    syncPointConfirmationState();
    const mobilePointConfirmMediaQuery = window.matchMedia("(max-width: 700px)");
    if (mobilePointConfirmMediaQuery.addEventListener) {
      mobilePointConfirmMediaQuery.addEventListener("change", syncPointConfirmationState);
    } else if (mobilePointConfirmMediaQuery.addListener) {
      mobilePointConfirmMediaQuery.addListener(syncPointConfirmationState);
    }
    initTemporaryParcels(map);

    map.on("click", handleMapClick);
    window.MapExploreMode?.mount?.({
      map,
      canEnter: () => !isParcelInteractionLocked(),
      onChange: () => syncLocationActionState(),
    });

    window.appMap = map;
    scheduleFloodRecurrencePrefetch(map, overlayLayers);
    processDetailLinkLocation().catch(() => {
      window.MapUi.showLocationMessage(window.MapUi.text.apiError);
    });
    requestStartupLocation();
  }

  function requestStartupLocation() {
    const params = new URLSearchParams(window.location.search);
    if (params.has("lat") || params.has("lng") || params.has("parcelId") ||
      !window.isSecureContext || !navigator.geolocation) return;
    const startingRevision = selectedPointRevision;
    const accepts = () => startupLocationGuard.accepts() && startingRevision === selectedPointRevision &&
      !isParcelDrawingActive && !isParcelInteractionLocked();
    navigator.geolocation.getCurrentPosition((position) => {
      if (!accepts()) return;
      handleLocationSuccess(position);
    }, (error) => {
      if (accepts()) handleLocationError(error);
    }, GEOLOCATION_OPTIONS);
  }

  function handleMapClick(event) {
    if (
      typeof window.MapUi.isMobileLayerDrawerOpen === "function"
      && window.MapUi.isMobileLayerDrawerOpen()
    ) {
      window.MapUi.closeMobileLayerDrawer?.();
      return;
    }
    if (isParcelInteractionLocked()) {
      return;
    }

    const selectedPoint = setSelectedPoint({
      lat: event.latlng.lat,
      lng: event.latlng.lng,
      accuracy: null,
    }, "map");
    if (!selectedPoint) {
      return;
    }

    window.MapUi.showMapSelectionReady(selectedPoint);
    markSelectedPointPending(true);
  }

  function handleMarkerDragEnd(event) {
    if (isParcelInteractionLocked()) {
      return;
    }

    const position = event.target.getLatLng();

    const selectedPoint = setSelectedPoint({
      lat: position.lat,
      lng: position.lng,
      accuracy: null,
    }, "drag", { updateMarker: false });
    if (!selectedPoint) {
      return;
    }

    window.MapUi.showDragSelectionReady(selectedPoint);
    markSelectedPointPending(true);
  }

  function requestCurrentLocation() {
    startupLocationGuard.cancel();
    if (isParcelInteractionLocked()) {
      window.MapUi.showLocationMessage(window.MapUi.text.parcelEditLocked);
      return;
    }

    if (!window.isSecureContext) {
      window.MapUi.showLocationMessage(window.MapUi.text.secureContext);
      return;
    }

    window.MapUi.showGpsLoading();

    if (!navigator.geolocation) {
      window.MapUi.showLocationMessage(window.MapUi.text.unsupported);
      return;
    }

    invalidateConfirmedPoint();
    navigator.geolocation.getCurrentPosition(
      handleLocationSuccess,
      handleLocationError,
      GEOLOCATION_OPTIONS,
    );
  }

  function handleLocationSuccess(position) {
    if (isParcelInteractionLocked()) {
      window.MapUi.showLocationMessage(window.MapUi.text.parcelEditLocked);
      return;
    }

    const selectedPoint = setSelectedPoint({
      lat: position.coords.latitude,
      lng: position.coords.longitude,
      accuracy: position.coords.accuracy,
    }, "gps", { accuracyCircle: "update" });
    if (!selectedPoint) {
      window.MapUi.showLocationMessage(window.MapUi.text.positionUnavailable);
      return;
    }

    window.MapUi.showGpsReady(selectedPoint);
    markSelectedPointPending(true);
  }

  function handleLocationError(error) {
    window.MapUi.showLocationMessage(window.MapUi.getGeolocationErrorMessage(error));
  }

  function updateLocationMarker(location) {
    const latLng = [location.lat, location.lng];

    if (!locationMarker) {
      locationMarker = L.marker(latLng, {
        draggable: true,
        bubblingMouseEvents: false,
      }).addTo(appMap);
      locationMarker.on("click", dismissSelectedPoint);
      locationMarker.on("dragstart", () => {
        invalidateConfirmedPoint();
      });
      locationMarker.on("dragend", handleMarkerDragEnd);
    } else {
      locationMarker.setLatLng(latLng);
    }
  }

  function updateAccuracyCircle(location) {
    const latLng = [location.lat, location.lng];

    if (!accuracyCircle) {
      accuracyCircle = L.circle(latLng, {
        radius: location.accuracy || 0,
        color: "#0f766e",
        weight: 1,
        fillColor: "#14b8a6",
        fillOpacity: 0.14,
      }).addTo(appMap);
    } else {
      accuracyCircle.setLatLng(latLng);
      accuracyCircle.setRadius(location.accuracy || 0);
    }

    appMap.setView(latLng, 17);
  }

  function removeAccuracyCircle() {
    if (!accuracyCircle) {
      return;
    }

    appMap.removeLayer(accuracyCircle);
    accuracyCircle = null;
  }

  function refreshSelectedPointPopup(openPopup) {
    if (!locationMarker || !isValidSelectedLocation()) {
      closeResultPopup();
      return;
    }

    closeResultPopup();
    resultPopup = L.popup().setLatLng(locationMarker.getLatLng());

    if (hasConfirmedCurrentPoint()) {
      resultPopup.setContent(
        window.MapUi.createPopupContent(currentPointResult, {
          onOpenResult: openCurrentPointResult,
        }),
      );
    } else {
      closeResultPopup();
      syncLocationActionState();
      return;
    }

    locationMarker.bindPopup(resultPopup);
    if (openPopup) {
      locationMarker.openPopup();
    }
  }

  function markSelectedPointPending(openPopup = true) {
    if (!hasConfirmedCurrentPoint()) {
      window.MapUi.closeCurrentResultPanel();
      closeResultPopup();
      syncLocationActionState();
      return;
    }
    refreshSelectedPointPopup(openPopup);
    syncLocationActionState();
  }

  function openCurrentPointResult() {
    if (!hasConfirmedCurrentPoint()) {
      syncPointConfirmationState();
      return;
    }

    clearParcelDetailPanelState();
    window.MapUi.renderResultPanel(currentPointResult);
    syncPointConfirmationState();
  }

  async function confirmSelectedLocation() {
    if (isParcelInteractionLocked()) {
      window.MapUi.showLocationMessage(window.MapUi.text.parcelEditLocked);
      return;
    }

    if (isPointAnalysisLoading) {
      return;
    }

    if (!isValidSelectedLocation()) {
      window.MapUi.showLocationMessage(window.MapUi.text.positionUnavailable);
      return;
    }

    if (pointRequestController) {
      pointRequestController.abort();
    }

    pointRequestController = new AbortController();
    const requestController = pointRequestController;
    const requestLocation = window.MapPointState.createConfirmedPoint(selectedLocation);
    if (!requestLocation) {
      window.MapUi.showLocationMessage(window.MapUi.text.positionUnavailable);
      return;
    }

    const requestPointKey = createPointKey(requestLocation);
    const requestPointRevision = selectedPointRevision;

    isPointAnalysisLoading = true;
    if (isLiffModeEnabled()) {
      invalidateConfirmedPoint({ clearStatus: false });
    }
    window.MapUi.setConfirmEnabled(false);
    syncPointConfirmationState();

    if (window.MapUi.isMobileLayout()) {
      window.MapUi.showLocationMessage(window.MapUi.text.apiLoading);
    } else {
      clearParcelDetailPanelState();
      window.MapUi.showAnalysisLoading();
    }

    try {
      const data = await requestPointAnalysis(requestLocation, {
        signal: requestController.signal,
      });

      if (pointRequestController !== requestController || selectedPointRevision !== requestPointRevision) return;

      if (data.success === false) {
        throw new Error(data.error || window.MapUi.text.apiError);
      }

      if (
        selectedPointRevision !== requestPointRevision ||
        !window.MapPointState.shouldAcceptPointAnalysisResponse(
          requestLocation,
          selectedLocation,
        ) ||
        createPointKey(selectedLocation) !== requestPointKey
      ) {
        invalidateConfirmedPoint({ clearStatus: false });
        refreshSelectedPointPopup(false);
        return;
      }

      currentPointResult = data;
      confirmedPointKey = requestPointKey;

      clearParcelDetailPanelState();
      window.MapUi.renderResultPanel(data);
      if (data.found !== false) {
        refreshSelectedPointPopup(false);
      } else {
        closeResultPopup();
      }
      markLineSummaryPointConfirmed(requestLocation);
      if (showFloodRasterPointDetail) {
        void showFloodRasterPointDetail(requestLocation, {
          shouldDisplay: () => (
            selectedPointRevision === requestPointRevision
            && createPointKey(selectedLocation) === requestPointKey
          ),
        });
      }
    } catch (error) {
      if (pointRequestController !== requestController || selectedPointRevision !== requestPointRevision) return;
      if (error.name === "AbortError") {
        return;
      }

      invalidateConfirmedPoint({ clearStatus: false });
      isPointAnalysisLoading = false;
      window.MapUi.setConfirmEnabled(isValidSelectedLocation());
      syncPointConfirmationState();
      const message = getPointAnalysisErrorMessage(error);
      if (message) {
        window.MapUi.showLocationMessage(message);
      } else {
        window.MapUi.showApiError();
      }
    } finally {
      if (pointRequestController === requestController) {
        pointRequestController = null;
        isPointAnalysisLoading = false;
        window.MapUi.setConfirmEnabled(isValidSelectedLocation());
        syncPointConfirmationState();
      }
    }
  }

  function openResultPopup(data) {
    if (!locationMarker) {
      return;
    }

    closeResultPopup();

    resultPopup = L.popup()
      .setLatLng(locationMarker.getLatLng())
      .setContent(
        window.MapUi.createPopupContent(data, {
          onOpenResult: openCurrentPointResult,
        }),
      )
      .openOn(appMap);
  }

  function closeResultPopup() {
    if (!resultPopup) {
      return;
    }

    if (locationMarker) {
      locationMarker.unbindPopup();
    }
    resultPopup.remove();
    resultPopup = null;
  }

  window.addEventListener("DOMContentLoaded", initMap);
})(window);
