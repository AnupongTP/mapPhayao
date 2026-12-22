// Frontend API helpers: one configured API base, safe JSON parsing, and focused request builders.
(function (window) {
  const PARCEL_ID_PATTERN =
    /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/;
  const AUTH_REQUIRED_MESSAGE = "กรุณาเปิดระบบผ่าน LINE ใหม่อีกครั้ง";
  // Memory-only capability: never returned or stored with a queued payload.
  const OUTBOX_AUTH = Symbol("outboxAuth");
  const UPLOAD_STAGES = new Set(["REQUEST_RECEIVED", "AUTH_VERIFIED", "MULTIPART_PARSED",
    "PARCEL_LOOKUP", "PARCEL_VERIFIED", "IMAGE_VALIDATION", "IMAGE_PROCESSED",
    "SHEET_CHECK", "DRIVE_UPLOAD", "SHEET_UPDATE", "UPLOAD_COMPLETE"]);
  const UPLOAD_CODES = new Set(["IMAGE_CONFLICT", "DRIVE_NOT_CONFIGURED", "APPS_SCRIPT_TIMEOUT",
    "APPS_SCRIPT_NETWORK_ERROR", "APPS_SCRIPT_REJECTED", "APPS_SCRIPT_HTTP_ERROR",
    "APPS_SCRIPT_INVALID_RESPONSE", "DRIVE_UPLOAD_ERROR", "SHEET_HEADER_MISMATCH",
    "SHEET_UPDATE_ERROR", "SHEET_READ_ERROR", "AUTH_REQUIRED", "PARCEL_NOT_FOUND",
    "IMAGE_TOO_LARGE", "IMAGE_UNSUPPORTED", "INVALID_UPLOAD", "UPLOAD_FAILED"]);
  const SAVED_IMAGE_RETRY_DELAYS = [500, 1000, 2000];
  const SAVED_IMAGE_RETRY_STATUSES = new Set([404, 500, 502, 503, 504]);

  function savedImageAbortError() {
    const error = new Error("Saved image request aborted");
    error.name = "AbortError";
    return error;
  }

  function waitForSavedImageRetry(delay, signal) {
    if (signal?.aborted) return Promise.reject(savedImageAbortError());
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        clearTimeout(timer);
        reject(savedImageAbortError());
      };
      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      }, delay);
      signal?.addEventListener("abort", onAbort, { once: true });
    });
  }

  function buildUrl(path) {
    return `${window.AppConfig.apiBaseUrl}${path}`;
  }

  async function parseJsonSafely(response) {
    try {
      return await response.json();
    } catch (error) {
      return null;
    }
  }

  function createRequestError(response, body) {
    const message =
      body && typeof body.error === "string" && body.error.trim()
        ? body.error.trim()
        : `API request failed: ${response.status}`;
    const requestError = new Error(message);
    requestError.statusCode = response.status;
    if (typeof body?.code === "string" && /^[A-Z][A-Z0-9_]{0,79}$/.test(body.code)) {
      requestError.code = body.code;
    }
    if (response.status === 429 || response.status === 503) {
      try {
        const value = response.headers?.get("Retry-After")?.trim();
        const delay = /^\d+$/.test(value || "") ? Number(value) * 1000 :
          /^[A-Za-z]{3}, \d{2} [A-Za-z]{3} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(value || "")
            ? Math.max(0, Date.parse(value) - Date.now()) : NaN;
        if (Number.isSafeInteger(delay) && delay >= 0) requestError.retryAfterMs = delay;
      } catch (_) { /* An optional header cannot break error handling. */ }
    }
    requestError.retryable = body?.retryable === true;
    requestError.ambiguous = body?.ambiguous === true;
    requestError.photoSetCommitted = body?.outcome === "PHOTO_SET_COMMITTED_METADATA_PENDING";
    return requestError;
  }

  async function getJson(path, options) {
    let requestOptions = options;
    if (options?.[OUTBOX_AUTH]) {
      requestOptions = { ...options };
      delete requestOptions[OUTBOX_AUTH];
    }
    const url = buildUrl(path);
    let response;
    try { response = await fetch(url, requestOptions); }
    catch (error) {
      // Only private queued-session requests classify rejection at the Fetch boundary.
      // Auth acquisition, URL construction and profile parsing errors stay fail-closed.
      if (options?.[OUTBOX_AUTH] && ["TypeError", "AbortError"].includes(error?.name)) {
        const transportError = new Error("Queued request transport unavailable");
        transportError.code = "OUTBOX_NETWORK_ERROR";
        transportError.retryable = true;
        throw transportError;
      }
      throw error;
    }
    const body = await parseJsonSafely(response);

    if (!response.ok) {
      throw createRequestError(response, body);
    }

    return body;
  }

  function getRiceSuitabilityAtPoint(lat, lng, options) {
    const params = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
    });

    return getJson(`/rice-suitability/point?${params.toString()}`, options);
  }

  function getLocationReport(lat, lng, options) {
    const params = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
    });

    return getJson(`/location-report?${params.toString()}`, options);
  }

  function getExploreNearby(lat, lng, options) {
    const params = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
    });

    return getJson(`/explore/nearby?${params.toString()}`, options);
  }

  function getFloodRecurrenceLayer(bbox, zoom, options) {
    const params = new URLSearchParams({
      bbox: String(bbox),
      zoom: String(zoom),
    });

    return getJson(`/hazard-layers/flood-recurrence?${params.toString()}`, options);
  }

  function getFloodRecurrenceGeneration(options) {
    return getJson("/hazard-layers/flood-recurrence-generation", {
      ...options,
      cache: "no-store",
    });
  }

  function getFloodRecurrenceAtPoint(lat, lng, options) {
    const params = new URLSearchParams({
      lat: String(lat),
      lng: String(lng),
    });
    return getJson(`/hazard-layers/flood-recurrence/point?${params.toString()}`, options);
  }

  function getDroughtRecurrenceLayer(options) {
    return getJson("/hazard-layers/drought-recurrence", options);
  }

  async function sendJson(path, body, method, options) {
    return getJson(path, {
      ...options,
      method,
      headers: {
        "Content-Type": "application/json",
        ...(options && options.headers ? options.headers : {}),
      },
      body: JSON.stringify(body),
    });
  }

  function assertParcelId(parcelId) {
    const value = typeof parcelId === "string" ? parcelId.trim() : "";
    if (!PARCEL_ID_PATTERN.test(value)) {
      throw new TypeError("parcelId is invalid");
    }
    return value;
  }

  function assertClientRequestId(value) {
    if (typeof value !== "string" || !PARCEL_ID_PATTERN.test(value)) {
      throw new TypeError("clientRequestId is invalid");
    }
    return value;
  }

  function normalizeString(value) {
    if (value === null || value === undefined) {
      return undefined;
    }
    const text = String(value).trim();
    return text === "" ? undefined : text;
  }

  function cloneGeometry(geometry) {
    if (!geometry || typeof geometry !== "object") {
      return undefined;
    }
    return JSON.parse(JSON.stringify(geometry));
  }

  function createParcelBody(payload) {
    const source = payload && typeof payload === "object" ? payload : {};
    const body = {};
    if (Object.prototype.hasOwnProperty.call(source, "clientRequestId")) {
      body.clientRequestId = assertClientRequestId(source.clientRequestId);
    }
    const parcelName = normalizeString(source.parcelName);
    const cropType = normalizeString(source.cropType);
    const riceVariety = normalizeString(source.riceVariety);
    const plantingDate = normalizeString(source.plantingDate);
    const note = normalizeString(source.note);
    const geometry = cloneGeometry(source.geometry);

    if (parcelName) {
      body.parcelName = parcelName;
    }
    if (cropType) {
      body.cropType = cropType;
    }
    if (riceVariety) {
      body.riceVariety = riceVariety;
    }
    if (plantingDate) {
      body.plantingDate = plantingDate;
    }
    if (note) {
      body.note = note;
    }
    ["recorderRole", "landownerFirstName", "landownerLastName"].forEach(key => {
      if (Object.prototype.hasOwnProperty.call(source, key)) body[key] = normalizeString(source[key]);
    });
    if (Object.prototype.hasOwnProperty.call(source, "waterSources")) {
      body.waterSources = source.waterSources;
      body.waterSourceOther = source.waterSourceOther ?? null;
    }
    if (geometry) {
      body.geometry = geometry;
    }

    return body;
  }

  function createParcelPatchBody(payload) {
    const source = payload && typeof payload === "object" ? payload : {};
    const body = {};

    ["parcelName", "cropType", "riceVariety", "plantingDate", "note"].forEach((key) => {
      if (!Object.prototype.hasOwnProperty.call(source, key)) {
        return;
      }
      body[key] =
        source[key] === null || source[key] === undefined
          ? null
          : String(source[key]).trim();
    });

    if (Object.prototype.hasOwnProperty.call(source, "geometry")) {
      const geometry = cloneGeometry(source.geometry);
      if (geometry) {
        body.geometry = geometry;
      }
    }

    ["recorderRole", "landownerFirstName", "landownerLastName"].forEach(key => {
      if (Object.prototype.hasOwnProperty.call(source, key)) body[key] = normalizeString(source[key]);
    });
    if (Object.prototype.hasOwnProperty.call(source, "waterSources")) {
      body.waterSources = source.waterSources;
      body.waterSourceOther = source.waterSourceOther ?? null;
    }

    return body;
  }

  async function getCurrentLiffIdToken() {
    if (
      !window.MapLiffMode ||
      typeof window.MapLiffMode.getCurrentIdToken !== "function"
    ) {
      const error = new Error(AUTH_REQUIRED_MESSAGE);
      error.statusCode = 401;
      throw error;
    }

    const token = await window.MapLiffMode.getCurrentIdToken();
    if (typeof token !== "string" || !token.trim()) {
      const error = new Error(AUTH_REQUIRED_MESSAGE);
      error.statusCode = 401;
      throw error;
    }
    return token;
  }

  async function getAuthorization(options) {
    return options?.[OUTBOX_AUTH] || `Bearer ${await getCurrentLiffIdToken()}`;
  }

  async function sendAuthenticatedParcelJson(path, body, method, options) {
    const authorization = await getAuthorization(options);
    const requestOptions = {
      ...options,
      method,
      headers: {
        Authorization: authorization,
        ...(options && options.headers ? options.headers : {}),
        ...(options?.[OUTBOX_AUTH] ? { Authorization: authorization } : {}),
      },
    };

    if (body !== undefined) {
      requestOptions.headers = {
        ...requestOptions.headers,
        "Content-Type": "application/json",
      };
      requestOptions.body = JSON.stringify(body);
    }

    return getJson(path, requestOptions);
  }

  window.MapApi = {
    createOutboxSession: async function () {
      const authorization = `Bearer ${await getCurrentLiffIdToken()}`;
      const boundOptions = options => {
        // Normalize every HeadersInit form and remove auth case-insensitively.
        // Canonicalize the shared JSON default as well, so helpers replace it
        // rather than adding a second case-variant that Fetch would combine.
        const headers = new Headers(options?.headers);
        headers.delete("authorization");
        const contentType = headers.get("content-type");
        headers.delete("content-type");
        return { ...options,
          headers: { ...Object.fromEntries(headers),
            ...(contentType !== null ? { "Content-Type": contentType } : {}),
            Authorization: authorization },
          [OUTBOX_AUTH]: authorization };
      };
      const result = await sendAuthenticatedParcelJson("/parcels/profile", undefined, "GET",
        boundOptions({ cache: "no-store" }));
      const profile = result?.profile;
      if (!profile || typeof profile.userId !== "string" || !PARCEL_ID_PATTERN.test(profile.userId) ||
          typeof profile.complete !== "boolean") {
        const error = new Error(AUTH_REQUIRED_MESSAGE);
        error.statusCode = 401;
        throw error;
      }
      const api = Object.freeze({
        analyzePolygonArea: (payload, options) => window.MapApi.analyzePolygonArea(payload, boundOptions(options)),
        createParcel: (payload, options) => window.MapApi.createParcel(payload, boundOptions(options)),
        getParcelCreateRequest: (key, options) => window.MapApi.getParcelCreateRequest(key, boundOptions(options)),
        getMyParcel: (id, options) => window.MapApi.getMyParcel(id, boundOptions(options)),
        uploadParcelImage: (id, file, photoId, options) => window.MapApi.uploadParcelImage(id, file, photoId, boundOptions(options)),
      });
      return Object.freeze({ userId: profile.userId, complete: profile.complete, api });
    },
    getJson,
    buildUrl,
    createParcelBody,
    createParcelPatchBody,
    getRiceSuitabilityAtPoint,
    getLocationReport,
    getExploreNearby,
    getFloodRecurrenceLayer,
    getFloodRecurrenceGeneration,
    getFloodRecurrenceAtPoint,
    getDroughtRecurrenceLayer,
    analyzeLineLocation: function (payload, options) {
      return sendJson("/line/location-analysis", payload, "POST", options);
    },
    sendLineLocationSummary: async function (payload, options) {
      const body = window.MapPointState.createLineSummaryPayload(payload);
      const result = await sendJson(
        "/line/location-summary",
        body,
        "POST",
        options,
      );

      if (!result || result.ok !== true || result.status !== "SENT") {
        throw new Error("LINE summary request did not return SENT");
      }

      return result;
    },
    analyzePolygonArea: function (payload, options) {
      return sendJson("/area-analysis/polygon", payload, "POST", options);
    },
    createParcel: function (payload, options) {
      return sendAuthenticatedParcelJson(
        "/parcels",
        createParcelBody(payload),
        "POST",
        options,
      );
    },
    getParcelCreateRequest: function (clientRequestId, options) {
      return sendAuthenticatedParcelJson(
        `/parcels/create-requests/${encodeURIComponent(assertClientRequestId(clientRequestId))}`,
        undefined, "GET", { ...options, cache: "no-store" });
    },
    getParcelNameSuggestion: function (options) {
      return sendAuthenticatedParcelJson("/parcels/name-suggestion", undefined, "GET", {
        ...options, cache: "no-store",
      });
    },
    beginSavedPhotoEdit: function (parcelId, payload) {
      return sendAuthenticatedParcelJson(
        `/parcels/${encodeURIComponent(assertParcelId(parcelId))}/photo-edits`, payload, "POST");
    },
    getSavedPhotoEdit: function (parcelId, operationId) {
      return sendAuthenticatedParcelJson(
        `/parcels/${encodeURIComponent(assertParcelId(parcelId))}/photo-edits/${encodeURIComponent(operationId)}`,
        undefined, "GET");
    },
    finalizeSavedPhotoEdit: function (parcelId, operationId) {
      return sendAuthenticatedParcelJson(
        `/parcels/${encodeURIComponent(assertParcelId(parcelId))}/photo-edits/${encodeURIComponent(operationId)}/finalize`,
        {}, "POST");
    },
    uploadParcelImage: async function (parcelId, file, clientPhotoId, options = {}) {
      const authorization = await getAuthorization(options);
      const body = new FormData();
      body.append("image", file);
      body.append("clientPhotoId", clientPhotoId);
      let response;
      try {
        options.onRequestStart?.();
        const operationId = options.photoEditOperationId;
        const path = operationId
          ? `/parcels/${encodeURIComponent(assertParcelId(parcelId))}/photo-edits/` +
            `${encodeURIComponent(operationId)}/images`
          : `/parcels/${encodeURIComponent(assertParcelId(parcelId))}/images`;
        const request = fetch(buildUrl(path), {
          method: "POST",
          headers: { Authorization: authorization, "X-Photo-Attempt": String(options.attempt || 0) },
          body,
          ...(options.signal ? { signal: options.signal } : {}),
        });
        options.onWaiting?.();
        response = await request;
      } catch (error) {
        error.ambiguous = true;
        error.diagnosticStage = error?.name === "AbortError" ? "REQUEST_ABORTED" : "NETWORK_NO_RESPONSE";
        error.diagnosticCode = error.diagnosticStage;
        error.stage = error.diagnosticStage;
        error.code = error.diagnosticCode;
        throw error;
      }
      const result = await parseJsonSafely(response);
      if (!response.ok) {
        const error = createRequestError(response, result);
        error.diagnosticStage = UPLOAD_STAGES.has(result?.stage) ? result.stage : "BACKEND_HTTP_ERROR";
        error.diagnosticCode = UPLOAD_CODES.has(result?.code) ? result.code : "BACKEND_HTTP_ERROR";
        error.stage = error.diagnosticStage;
        error.code = error.diagnosticCode;
        error.requestId = /^[A-F0-9]{8}$/.test(result?.requestId || "") ? result.requestId : null;
        throw error;
      }
      options.onDiagnostic?.({ stage: result?.stage === "UPLOAD_COMPLETE" ? result.stage : null,
        requestId: /^[A-F0-9]{8}$/.test(result?.requestId || "") ? result.requestId : null });
      return result.image;
    },
    getParcelImageBlob: async function (parcelId, imageId, options = {}) {
      if (typeof imageId !== "string" || !/^[A-Za-z0-9_-]+\.webp$/.test(imageId)) {
        throw new TypeError("imageId is invalid");
      }
      const safeParcelId = assertParcelId(parcelId);
      const idToken = await getCurrentLiffIdToken();
      const url = buildUrl(`/parcels/${encodeURIComponent(safeParcelId)}` +
        `/images/${encodeURIComponent(imageId)}/content`);
      for (let attempt = 1; attempt <= SAVED_IMAGE_RETRY_DELAYS.length + 1; attempt += 1) {
        if (options.signal?.aborted) throw savedImageAbortError();
        window.console?.info?.("[ParcelImageRead] FETCH", { attempt });
        try {
          let response;
          const started = window.performance?.now?.() ?? Date.now();
          try {
            response = await fetch(url, {
              ...options,
              method: "GET",
              headers: { Authorization: `Bearer ${idToken}` },
            });
          } catch (error) {
            if (error?.name === "AbortError") throw error;
            const transportError = new Error("Saved image transport failed");
            transportError.isSavedImageTransportFailure = true;
            throw transportError;
          }
          if (!response.ok) {
            const requestError = createRequestError(response, await parseJsonSafely(response));
            requestError.isSavedImageHttpFailure = true;
            throw requestError;
          }
          if (!/^image\/webp(?:;|$)/i.test(response.headers.get("Content-Type") || "")) {
            const error = new Error("Invalid parcel image response");
            error.nonRetryableImageRead = true;
            throw error;
          }
          const blob = await response.blob();
          if (options.signal?.aborted) throw savedImageAbortError();
          try {
            const timing = { attempt, status: response.status,
              clientMs: Math.max(0, (window.performance?.now?.() ?? Date.now()) - started) };
            const header = response.headers.get("Server-Timing") || "";
            for (const match of header.matchAll(/(?:^|,)\s*(ownership|provider|backend);dur=([0-9]+(?:\.[0-9]+)?)(?=,|$)/g)) {
              const value = Number(match[2]);
              if (Number.isFinite(value)) timing[`${match[1]}Ms`] = value;
            }
            window.console?.info?.("[ParcelImageTiming]", timing);
          } catch (_) {
            // Diagnostics must not affect a successful protected image read.
          }
          window.console?.info?.("[ParcelImageRead] SUCCESS", { attempts: attempt });
          return blob;
        } catch (error) {
          if (options.signal?.aborted || error?.name === "AbortError") throw error;
          const status = Number.isInteger(error?.statusCode) ? error.statusCode : null;
          const retryable = error?.isSavedImageTransportFailure === true ||
            (error?.isSavedImageHttpFailure === true && SAVED_IMAGE_RETRY_STATUSES.has(status));
          if (retryable && attempt <= SAVED_IMAGE_RETRY_DELAYS.length) {
            window.console?.warn?.("[ParcelImageRead] RETRY", {
              attempt: attempt + 1, maxAttempts: SAVED_IMAGE_RETRY_DELAYS.length + 1, status,
            });
            await waitForSavedImageRetry(SAVED_IMAGE_RETRY_DELAYS[attempt - 1], options.signal);
            continue;
          }
          window.console?.error?.("[ParcelImageRead] FAILED", { attempts: attempt, status });
          throw error;
        }
      }
    },
    getUserProfile: function () { return sendAuthenticatedParcelJson("/parcels/profile", undefined, "GET"); },
    saveUserProfile: function (value) { return sendAuthenticatedParcelJson("/parcels/profile", value, "PUT"); },
    getNearbyOutlines: function (bbox, options) { return sendAuthenticatedParcelJson(`/parcels/nearby-outlines?bbox=${encodeURIComponent(bbox)}`, undefined, "GET", options); },
    listMyParcels: function (options) {
      return sendAuthenticatedParcelJson("/parcels/mine", undefined, "GET", options);
    },
    getMyParcel: function (parcelId, options) {
      return sendAuthenticatedParcelJson(
        `/parcels/${encodeURIComponent(assertParcelId(parcelId))}`,
        undefined,
        "GET",
        options,
      );
    },
    updateMyParcel: function (parcelId, patch, options) {
      return sendAuthenticatedParcelJson(
        `/parcels/${encodeURIComponent(assertParcelId(parcelId))}`,
        createParcelPatchBody(patch),
        "PATCH",
        options,
      );
    },
    deleteMyParcel: function (parcelId, options) {
      return sendAuthenticatedParcelJson(
        `/parcels/${encodeURIComponent(assertParcelId(parcelId))}`,
        undefined,
        "DELETE",
        options,
      );
    },
    analyzeMyParcel: function (parcelId, options) {
      return sendAuthenticatedParcelJson(
        `/parcels/${encodeURIComponent(assertParcelId(parcelId))}/analyze`,
        undefined,
        "POST",
        options,
      );
    },
    getProvinces: function () {
      return getJson("/pgconnect/provinces");
    },
    getLandmarks: function () {
      return getJson("/pgconnect/landmarks");
    },
  };
})(window);
