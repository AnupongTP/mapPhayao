(function (root, factory) {
  const tools = factory();
  if (typeof module === "object" && module.exports) module.exports = tools;
  else {
    root.DevNetworkToggle = tools;
    tools.init(root, root.document);
  }
})(typeof window === "undefined" ? globalThis : window, function () {
  function isToggleEnabled(hostname, search) {
    if (hostname === "dev--mapphayaoliff.netlify.app") return true;
    return (hostname === "localhost" || hostname === "127.0.0.1") &&
      new URLSearchParams(search || "").get("devnet") === "1";
  }

  // TEMPORARY keyboard A/B experiment (2026-12-18): dev-only switch that skips
  // MapResize.createKeyboardPad so phone recordings can compare with/without it.
  // Remove after the keyboard jump is diagnosed.
  const KBPAD_KEY = "dev-kbpad-off";
  function isKeyboardPadDisabled(win) {
    if (!win?.location || !isToggleEnabled(win.location.hostname, win.location.search)) return false;
    try {
      const flag = new URLSearchParams(win.location.search || "").get("kbpad");
      if (flag === "off") win.localStorage.setItem(KBPAD_KEY, "1");
      if (flag === "on") win.localStorage.removeItem(KBPAD_KEY);
      return win.localStorage.getItem(KBPAD_KEY) === "1";
    } catch (_) {
      return false;
    }
  }

  function createNetworkSimulator(win) {
    const originalFetch = win.fetch;
    const originalOnline = Object.getOwnPropertyDescriptor(win.navigator, "onLine");
    let offline = false;
    let overridden = false;

    function setOffline(value) {
      const next = Boolean(value);
      if (next === offline) return;
      offline = next;

      if (offline) {
        win.fetch = function () {
          return Promise.reject(new TypeError("Failed to fetch"));
        };
        try {
          Object.defineProperty(win.navigator, "onLine", { configurable: true, get: () => false });
          overridden = true;
        } catch (error) {
          console.warn("Unable to simulate navigator.onLine", error);
        }
      } else {
        win.fetch = originalFetch;
        if (overridden) {
          if (originalOnline) Object.defineProperty(win.navigator, "onLine", originalOnline);
          else delete win.navigator.onLine;
          overridden = false;
        }
      }
      win.dispatchEvent(new win.Event(offline ? "offline" : "online"));
    }

    return { isOffline: () => offline, setOffline };
  }

  function init(win, doc) {
    if (!isToggleEnabled(win.location.hostname, win.location.search)) return;
    const simulator = createNetworkSimulator(win);

    function mount() {
      if (doc.getElementById("dev-network-toggle")) return;
      const style = doc.createElement("style");
      style.textContent = `
        #dev-network-toggle {
          position: fixed; top: calc(8px + env(safe-area-inset-top)); left: 50%;
          transform: translateX(-50%); z-index: 4000; border-radius: 999px;
          padding: 6px 12px; min-height: 36px; font: 600 13px/1.4 Sarabun, sans-serif;
          background: #ffffff; border: 1px solid #0f766e; color: #0f766e;
          box-shadow: 0 3px 12px rgba(15,40,31,.18); cursor: pointer;
        }
        #dev-network-toggle[aria-pressed="true"] {
          background: #fffbeb; border-color: #fbbf24; color: #92400e;
        }
        #dev-network-toggle:focus-visible { outline: 3px solid #99f6e4; outline-offset: 2px; }
        #dev-profile-preview {
          position: fixed; top: calc(52px + env(safe-area-inset-top)); left: 50%;
          transform: translateX(-50%); z-index: 4000; border-radius: 999px;
          padding: 6px 12px; min-height: 36px; font: 600 13px/1.4 Sarabun, sans-serif;
          background: #ffffff; border: 1px solid #0f766e; color: #0f766e;
          box-shadow: 0 3px 12px rgba(15,40,31,.18); cursor: pointer;
        }
        #dev-profile-preview:focus-visible { outline: 3px solid #99f6e4; outline-offset: 2px; }
        #dev-kbpad-toggle {
          position: fixed; top: calc(96px + env(safe-area-inset-top)); left: 50%;
          transform: translateX(-50%); z-index: 4000; border-radius: 999px;
          padding: 6px 12px; min-height: 36px; font: 600 13px/1.4 Sarabun, sans-serif;
          background: #ffffff; border: 1px solid #0f766e; color: #0f766e;
          box-shadow: 0 3px 12px rgba(15,40,31,.18); cursor: pointer;
        }
        #dev-kbpad-toggle[aria-pressed="true"] { background: #fffbeb; border-color: #fbbf24; color: #92400e; }
      `;
      doc.head.appendChild(style);
      const button = doc.createElement("button");
      button.type = "button";
      button.id = "dev-network-toggle";
      function update() {
        const offline = simulator.isOffline();
        button.setAttribute("aria-pressed", String(offline));
        button.textContent = offline ? "✈️ ออฟไลน์ (จำลอง)" : "🌐 ออนไลน์";
      }
      button.addEventListener("click", function () {
        simulator.setOffline(!simulator.isOffline());
        update();
      });
      update();
      doc.body.appendChild(button);

      const preview = doc.createElement("button");
      preview.type = "button";
      preview.id = "dev-profile-preview";
      preview.textContent = "👤 ดูหน้าผู้ใช้ใหม่";
      preview.addEventListener("click", function () {
        win.MapUserProfile?.previewNewUser?.();
      });
      doc.body.appendChild(preview);

      const kbpad = doc.createElement("button");
      kbpad.type = "button";
      kbpad.id = "dev-kbpad-toggle";
      const kbpadOff = isKeyboardPadDisabled(win);
      kbpad.setAttribute("aria-pressed", String(kbpadOff));
      kbpad.textContent = kbpadOff ? "⌨️ kbpad: ปิด" : "⌨️ kbpad: เปิด";
      kbpad.addEventListener("click", function () {
        try {
          if (kbpadOff) win.localStorage.removeItem(KBPAD_KEY);
          else win.localStorage.setItem(KBPAD_KEY, "1");
        } catch (_) { return; }
        win.location.reload();
      });
      doc.body.appendChild(kbpad);
    }

    if (doc.body) mount();
    else doc.addEventListener("DOMContentLoaded", mount, { once: true });
  }

  return { isToggleEnabled, isKeyboardPadDisabled, createNetworkSimulator, init };
});
