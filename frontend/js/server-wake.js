(function (root, factory) {
  const tools = factory();
  if (typeof module === 'object' && module.exports) module.exports = tools;
  else root.MapServerWake = tools.start(root);
})(typeof window === 'undefined' ? globalThis : window, function () {
  function start(win) {
    const state = { startedAt: Date.now(), done: false, ok: null };
    const status = () => ({ ...state });
    const baseUrl = typeof win.AppConfig?.apiBaseUrl === 'string'
      ? win.AppConfig.apiBaseUrl.trim().replace(/\/+$/, '') : '';
    if (!baseUrl) {
      state.done = true;
      return Object.freeze({ status });
    }

    try {
      const signal = win.AbortSignal.timeout(90000);
      Promise.resolve(win.fetch(`${baseUrl}/health`, {
        cache: 'no-store', credentials: 'omit', signal,
      })).then(response => {
        state.done = true;
        state.ok = response?.ok === true;
      }, () => {
        state.done = true;
        state.ok = false;
      });
    } catch (_) {
      state.done = true;
      state.ok = false;
    }

    return Object.freeze({ status });
  }

  return Object.freeze({ start });
});
