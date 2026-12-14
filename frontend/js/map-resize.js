(function (root, factory) {
  const tools = factory();
  if (typeof module === "object" && module.exports) module.exports = tools;
  else root.MapResize = tools;
})(typeof window === "undefined" ? globalThis : window, function () {
  const NON_TEXT_INPUT_TYPES = new Set([
    "button", "submit", "reset", "checkbox", "radio", "file", "image", "range", "color", "hidden",
  ]);

  function isTextEntryElement(el) {
    if (!el) return false;
    if (el.tagName === "TEXTAREA" || el.tagName === "SELECT") return true;
    if (el.isContentEditable) return true;
    if (el.tagName === "INPUT") {
      const type = String(el.type || "text").toLowerCase();
      return !NON_TEXT_INPUT_TYPES.has(type);
    }
    return false;
  }

  // Debounces map resizes and defers them while a text field is focused (the
  // mobile keyboard resizes the page repeatedly). Focus is checked when the
  // timer fires, not when the event happens.
  function createMapResizeController({ invalidate, isEditingText, setTimer, clearTimer, delayMs = 200 }) {
    let timer = null;
    let pending = false;

    function schedule(work) {
      if (timer !== null) clearTimer(timer);
      timer = setTimer(() => {
        timer = null;
        work();
      }, delayMs);
    }

    function invalidateNow() {
      pending = false;
      invalidate();
    }

    function settleUnlessEditing() {
      if (isEditingText()) pending = true;
      else invalidateNow();
    }

    return {
      onResize() {
        schedule(settleUnlessEditing);
      },
      onOrientationChange() {
        schedule(invalidateNow);
      },
      onFocusOut() {
        if (!pending) return;
        schedule(settleUnlessEditing);
      },
    };
  }

  // Freezes a mobile form container's height (and optionally its top offset) in
  // px so the on-screen keyboard slides over it instead of resizing it per frame.
  function lockViewportHeight(element, win, { freezeTop = false } = {}) {
    if (!element || !win || !win.matchMedia?.("(max-width: 700px)")?.matches) {
      return () => {};
    }

    let timer = null;
    let unlocked = false;

    function apply(remeasure) {
      if (freezeTop && typeof element.getBoundingClientRect === "function") {
        if (remeasure) element.classList?.remove?.("is-viewport-locked");
        element.style?.setProperty?.("--locked-top", `${element.getBoundingClientRect().top}px`);
      }
      element.style?.setProperty?.("--locked-vh", `${win.innerHeight}px`);
      element.classList?.add?.("is-viewport-locked");
    }

    function onOrientationChange() {
      if (timer !== null) win.clearTimeout(timer);
      timer = win.setTimeout(() => {
        timer = null;
        if (!unlocked) apply(true);
      }, 200);
    }

    apply(false);
    win.addEventListener?.("orientationchange", onOrientationChange);

    return function unlock() {
      if (unlocked) return;
      unlocked = true;
      if (timer !== null) {
        win.clearTimeout(timer);
        timer = null;
      }
      win.removeEventListener?.("orientationchange", onOrientationChange);
      element.classList?.remove?.("is-viewport-locked");
      element.style?.removeProperty?.("--locked-vh");
      element.style?.removeProperty?.("--locked-top");
    };
  }

  return { isTextEntryElement, createMapResizeController, lockViewportHeight };
});
