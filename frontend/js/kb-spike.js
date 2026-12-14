(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.KbSpike = api;
  if (typeof window !== "undefined" && typeof document !== "undefined") {
    api.init(window, document);
  }
})(typeof window === "undefined" ? globalThis : window, function () {
  const ALLOWED = new Set(["pad", "hidemap", "full"]);
  const STORAGE_KEY = "kb_spike_switches";

  function normalizeList(raw) {
    if (typeof raw !== "string") return [];
    const result = [];
    for (const part of raw.split(",")) {
      const token = part.trim().toLowerCase();
      if (ALLOWED.has(token) && !result.includes(token)) result.push(token);
    }
    return result;
  }

  function extractKbFromLiffState(stateValue) {
    if (typeof stateValue !== "string" || !stateValue) return null;
    let decoded = stateValue;
    try {
      decoded = decodeURIComponent(stateValue);
    } catch {
      decoded = stateValue;
    }
    const qIndex = decoded.indexOf("?");
    const query = qIndex >= 0 ? decoded.slice(qIndex + 1) : (decoded.includes("=") ? decoded : "");
    if (!query) return null;
    const stateParams = new URLSearchParams(query);
    return stateParams.has("kb") ? stateParams.get("kb") : null;
  }

  function parseKbSwitches(search, storage) {
    const params = new URLSearchParams(search || "");
    let raw = params.has("kb") ? params.get("kb") : null;
    if (raw === null && params.has("liff.state")) {
      raw = extractKbFromLiffState(params.get("liff.state"));
    }

    if (raw !== null) {
      const parsed = normalizeList(raw);
      try {
        if (parsed.length > 0) storage?.setItem?.(STORAGE_KEY, parsed.join(","));
        else storage?.removeItem?.(STORAGE_KEY);
      } catch {
        // Ignore storage errors in restricted WebViews.
      }
      return parsed;
    }

    try {
      const saved = storage?.getItem?.(STORAGE_KEY);
      return normalizeList(saved);
    } catch {
      return [];
    }
  }

  function init(win, doc) {
    const switches = parseKbSwitches(win.location?.search, win.sessionStorage);
    if (switches.length === 0) return switches;

    for (const name of switches) {
      doc.documentElement.classList.add(`kb-${name}`);
    }

    function mountBadge() {
      if (!doc.body || doc.getElementById("kb-spike-badge")) return;
      const badge = doc.createElement("div");
      badge.id = "kb-spike-badge";
      badge.className = "kb-spike-badge";
      badge.textContent = `kb: ${switches.join(",")}`;
      doc.body.appendChild(badge);
    }
    if (doc.body) mountBadge();
    else doc.addEventListener("DOMContentLoaded", mountBadge, { once: true });

    if (switches.includes("pad") && win.visualViewport) {
      setupKbPad(win, doc);
    }
    return switches;
  }

  function setupKbPad(win, doc) {
    const vv = win.visualViewport;
    let activeScroller = null;
    let activeLocked = null;
    let activeField = null;
    let scrollTimer = null;

    function isMobile() {
      return Boolean(win.matchMedia?.("(max-width: 700px)")?.matches);
    }

    function isTextField(el) {
      return Boolean(win.MapResize?.isTextEntryElement?.(el));
    }

    function clearPad() {
      if (scrollTimer !== null) {
        win.clearTimeout(scrollTimer);
        scrollTimer = null;
      }
      if (activeScroller) {
        activeScroller.classList.remove("kb-pad-active");
        activeScroller.style.removeProperty("--kb-pad");
      }
      activeScroller = null;
      activeLocked = null;
      activeField = null;
    }

    function updatePad(shouldScroll) {
      if (!activeScroller || !activeLocked || !activeField || !doc.contains(activeField)) {
        clearPad();
        return;
      }
      if (!isMobile()) {
        clearPad();
        return;
      }
      const lockedBottom = activeLocked.getBoundingClientRect().bottom;
      const visibleBottom = vv.offsetTop + vv.height;
      const overlap = Math.max(0, Math.ceil(lockedBottom - visibleBottom));
      if (overlap > 0) {
        activeScroller.style.setProperty("--kb-pad", `${overlap}px`);
        activeScroller.classList.add("kb-pad-active");
        if (shouldScroll) {
          if (scrollTimer !== null) win.clearTimeout(scrollTimer);
          const target = activeField;
          scrollTimer = win.setTimeout(() => {
            scrollTimer = null;
            if (doc.activeElement === target && typeof target.scrollIntoView === "function") {
              target.scrollIntoView({ block: "center", behavior: "smooth" });
            }
          }, 100);
        }
      } else {
        activeScroller.classList.remove("kb-pad-active");
        activeScroller.style.removeProperty("--kb-pad");
      }
    }

    doc.addEventListener("focusin", (event) => {
      if (!isMobile()) return;
      const target = event.target;
      if (!isTextField(target)) return;
      const locked = target.closest?.(".parcel-sheet-backdrop, .parcel-modal-backdrop, dialog.user-profile-dialog");
      const scroller = target.closest?.(".parcel-form-fields, .parcel-sheet-body, .parcel-modal, dialog.user-profile-dialog");
      if (!locked || !scroller) return;
      if (activeScroller && activeScroller !== scroller) clearPad();
      activeLocked = locked;
      activeScroller = scroller;
      activeField = target;
      updatePad(true);
    }, { capture: true });

    doc.addEventListener("focusout", () => {
      win.setTimeout(() => {
        if (!activeField || !doc.contains(activeField) || !isTextField(doc.activeElement)) {
          clearPad();
        }
      }, 0);
    }, { capture: true });

    const onViewportChange = () => updatePad(true);
    vv.addEventListener("resize", onViewportChange);
    vv.addEventListener("scroll", onViewportChange);
  }

  return { parseKbSwitches, init };
});
