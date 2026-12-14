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

  function keyboardOverlap(lockedBottom, vvOffsetTop, vvHeight) {
    return Math.max(0, Math.ceil(lockedBottom - (vvOffsetTop + vvHeight)));
  }

  // Adds bottom padding equal to the keyboard overlap on the active mobile form
  // scroll container and scrolls the focused field into view above the keyboard.
  function createKeyboardPad({ win, doc, delayMs = 100 } = {}) {
    if (!win || !doc || !win.visualViewport) {
      return { dispose() {} };
    }

    const vv = win.visualViewport;
    let activeScroller = null;
    let activeLocked = null;
    let activeField = null;
    let scrollTimer = null;
    let blurTimer = null;

    function isMobile() {
      return Boolean(win.matchMedia?.("(max-width: 700px)")?.matches);
    }

    function clearPad() {
      if (scrollTimer !== null) {
        win.clearTimeout(scrollTimer);
        scrollTimer = null;
      }
      if (blurTimer !== null) {
        win.clearTimeout(blurTimer);
        blurTimer = null;
      }
      if (activeScroller) {
        activeScroller.classList.remove("keyboard-pad-active");
        activeScroller.style.removeProperty("--keyboard-pad");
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
      const overlap = keyboardOverlap(
        activeLocked.getBoundingClientRect().bottom,
        vv.offsetTop,
        vv.height,
      );
      if (overlap > 0) {
        activeScroller.style.setProperty("--keyboard-pad", `${overlap}px`);
        activeScroller.classList.add("keyboard-pad-active");
        if (shouldScroll) {
          if (scrollTimer !== null) win.clearTimeout(scrollTimer);
          const target = activeField;
          scrollTimer = win.setTimeout(() => {
            scrollTimer = null;
            if (doc.activeElement === target && typeof target.scrollIntoView === "function") {
              target.scrollIntoView({ block: "center", behavior: "smooth" });
            }
          }, delayMs);
        }
      } else {
        activeScroller.classList.remove("keyboard-pad-active");
        activeScroller.style.removeProperty("--keyboard-pad");
      }
    }

    function onFocusIn(event) {
      if (!isMobile()) return;
      const target = event.target;
      if (!isTextEntryElement(target)) return;
      const locked = target.closest?.(".parcel-sheet-backdrop, .parcel-modal-backdrop, dialog.user-profile-dialog");
      const scroller = target.closest?.(".parcel-form-fields, .parcel-sheet-body, .parcel-modal, dialog.user-profile-dialog");
      if (!locked || !scroller) return;
      if (blurTimer !== null) {
        win.clearTimeout(blurTimer);
        blurTimer = null;
      }
      if (activeScroller && activeScroller !== scroller) clearPad();
      activeLocked = locked;
      activeScroller = scroller;
      activeField = target;
      updatePad(true);
    }

    function onFocusOut() {
      if (blurTimer !== null) win.clearTimeout(blurTimer);
      blurTimer = win.setTimeout(() => {
        blurTimer = null;
        if (!activeField || !doc.contains(activeField) || !isTextEntryElement(doc.activeElement)) {
          clearPad();
        }
      }, 0);
    }

    function onViewportChange() {
      updatePad(true);
    }

    doc.addEventListener("focusin", onFocusIn, { capture: true });
    doc.addEventListener("focusout", onFocusOut, { capture: true });
    vv.addEventListener("resize", onViewportChange);
    vv.addEventListener("scroll", onViewportChange);

    return {
      dispose() {
        clearPad();
        doc.removeEventListener?.("focusin", onFocusIn, { capture: true });
        doc.removeEventListener?.("focusout", onFocusOut, { capture: true });
        vv.removeEventListener?.("resize", onViewportChange);
        vv.removeEventListener?.("scroll", onViewportChange);
      },
    };
  }

  return {
    isTextEntryElement,
    createMapResizeController,
    lockViewportHeight,
    keyboardOverlap,
    createKeyboardPad,
  };
});
