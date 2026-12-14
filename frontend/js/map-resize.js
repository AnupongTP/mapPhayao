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

  return { isTextEntryElement, createMapResizeController };
});
