(function (window) {
  "use strict";
  let bearerToken = "";
  let unauthorizedHandler = null;
  let reauthRequested = false;

  function setToken(token) {
    bearerToken = typeof token === "string" ? token : "";
    reauthRequested = false;
  }

  function setUnauthorizedHandler(handler) {
    unauthorizedHandler = typeof handler === "function" ? handler : null;
  }

  function apiBase() {
    const value = window.AppConfig?.apiBaseUrl;
    if (typeof value !== "string" || !/^https?:\/\//i.test(value)) {
      throw new Error("ยังตั้งค่าการเชื่อมต่อระบบไม่สำเร็จ");
    }
    return value.replace(/\/$/, "");
  }

  async function request(path, options = {}, responseType = "json") {
    const headers = new Headers(options.headers || {});
    if (bearerToken) headers.set("Authorization", `Bearer ${bearerToken}`);
    if (options.body !== undefined && !(options.body instanceof FormData)) headers.set("Content-Type", "application/json");
    let response;
    try {
      response = await fetch(`${apiBase()}/admin${path}`, {
        method: options.method || "GET",
        headers,
        body: options.body === undefined ? undefined : options.body instanceof FormData ? options.body : JSON.stringify(options.body),
        cache: "no-store",
        signal: options.signal,
      });
    } catch (cause) {
      const error = new Error(cause?.name === "AbortError" ? "ยกเลิกคำขอแล้ว" : "เชื่อมต่อระบบไม่สำเร็จ กรุณาลองใหม่");
      error.name = cause?.name === "AbortError" ? "AbortError" : "Error";
      throw error;
    }
    if (response.status === 401 && !reauthRequested) {
      reauthRequested = true;
      try { unauthorizedHandler?.(); } catch { /* Auth UI reports the next step without leaking runtime details. */ }
    }
    if (!response.ok) {
      let message = "ระบบขัดข้อง กรุณาลองใหม่";
      try {
        const body = await response.json();
        if (typeof body?.error === "string" && body.error) message = body.error;
      } catch { /* Keep the sanitized default message. */ }
      const error = new Error(message);
      error.status = response.status;
      throw error;
    }
    return responseType === "blob" ? response.blob() : response.json();
  }

  const encoded = (value) => encodeURIComponent(String(value));
  const query = (values) => {
    const params = new URLSearchParams();
    Object.entries(values || {}).forEach(([key, value]) => {
      if (value !== undefined && value !== null && String(value).trim() !== "") params.set(key, String(value));
    });
    return params.toString();
  };

  const api = {
    setToken,
    setUnauthorizedHandler,
    requestJson: (path, options) => request(path, options, "json"),
    getBlob: (path, options) => request(path, options, "blob"),
    getMe: () => request("/me"),
    claim: (code) => request("/claim", { method: "POST", body: { code } }),
    listAdmins: () => request("/admins"),
    getStatus: () => request("/status"),
    checkCleanupJobPhotos: (id) => request(`/status/jobs/${encoded(id)}/check-photos`, { method: "POST", body: {} }),
    closeCleanupJob: (id) => request(`/status/jobs/${encoded(id)}/close`, { method: "POST", body: {} }),
    retryCleanupJob: (id) => request(`/status/jobs/${encoded(id)}/retry`, { method: "POST", body: {} }),
    createInvite: (expiresInDays) => request("/invites", { method: "POST", body: { expiresInDays } }),
    revokeInvite: (hash) => request(`/invites/${encoded(hash)}/revoke`, { method: "POST", body: {} }),
    removeAdmin: (userId) => request(`/admins/${encoded(userId)}`, { method: "DELETE" }),
    listParcels: (filters = {}, options = {}) => request(`/parcels?${query(filters)}`, options),
    getOverview: (filters, signal) => request(`/parcels/overview?${query(filters)}`, { signal }),
    listPoints: (filters, signal) => request(`/parcels/points?${query(filters)}`, { signal }),
    listOutlines: (bbox, filters, signal) => request(`/parcels/outlines?${query({ ...filters, bbox })}`, { signal }),
    listUsers: ({ signal, ...filters } = {}) => request(`/users?${query(filters)}`, { signal }),
    getUser: (id, options = {}) => request(`/users/${encoded(id)}`, options),
    updateUser: (id, body) => request(`/users/${encoded(id)}`, { method: "PATCH", body }),
    getParcel: (id, signal) => request(`/parcels/${encoded(id)}`, { signal }),
    updateOwnerContact: (id, contact) => request(`/parcels/${encoded(id)}/owner-contact`, { method: "PATCH", body: contact }),
    updateParcel: (id, data) => request(`/parcels/${encoded(id)}`, { method: "PATCH", body: data }),
    deleteParcel: (id, confirmParcelCode) => request(`/parcels/${encoded(id)}`, {
      method: "DELETE", body: { confirmParcelCode },
    }),
    getParcelImage: (id, index) => request(`/parcels/${encoded(id)}/images/${encoded(index)}/content`, {}, "blob"),
    listLog: (filters = {}, options = {}) => request(`/log?${query(filters)}`, options),
    revertLog: (id) => request(`/log/${encoded(id)}/revert`, { method: "POST", body: {} }),
    listTrash: () => request("/trash"),
    restoreParcel: (id) => request(`/trash/parcels/${encoded(id)}/restore`, { method: "POST", body: {} }),
    resyncParcelSheet: (id) => request(`/trash/parcels/${encoded(id)}/resync-sheet`, { method: "POST", body: {} }),
    restorePhoto: (key) => request(`/trash/photos/${encoded(key)}/restore`, { method: "POST", body: {} }),
    getTrashPhoto: (key) => request(`/trash/photos/${encoded(key)}/content`, {}, "blob"),
  };

  window.AdminApi = Object.freeze(api);
})(window);
