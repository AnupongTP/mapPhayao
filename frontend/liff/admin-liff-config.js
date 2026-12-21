(function (window) {
  "use strict";
  const prod = { liffId: "2010690813-4lFa6Jy8", endpointUrl: "https://mapphayaoliff.netlify.app/admin.html" };
  const dev = { liffId: "2010690813-VuGwPjXK", endpointUrl: "https://dev--mapphayaoliff.netlify.app/admin.html" };
  const byHost = {
    "mapphayaoliff.netlify.app": prod,
    "dev--mapphayaoliff.netlify.app": dev,
  };
  const hostname = window.location?.hostname || "";
  const isLocal = hostname === "localhost" || hostname === "127.0.0.1";
  const configured = byHost[hostname] || prod;
  const testId = isLocal ? window.__MAP_PHAYAO_E2E_CONFIG__?.adminLiffId : "";
  window.AdminLiffConfig = Object.freeze({
    ...configured,
    liffId: isLocal && typeof testId === "string" ? testId : configured.liffId,
  });
})(window);
