(function (window) {
  const DEFAULT_LIFF_CONFIG = {
    liffId: "2010690813-INkgQOS1",
    liffUrl: "https://liff.line.me/2010690813-INkgQOS1",
    endpointUrl: "https://mapphayaoliff.netlify.app/?liff=1",
  };
  const LIFF_CONFIG_BY_HOST = {
    "dev--mapphayaoliff.netlify.app": {
      liffId: "2010690813-erQIb0bb",
      liffUrl: "https://liff.line.me/2010690813-erQIb0bb",
      endpointUrl: "https://dev--mapphayaoliff.netlify.app/?liff=1",
    },
  };
  const hostname = window.location && window.location.hostname ? window.location.hostname : "";
  const selected = Object.prototype.hasOwnProperty.call(LIFF_CONFIG_BY_HOST, hostname)
    ? LIFF_CONFIG_BY_HOST[hostname]
    : DEFAULT_LIFF_CONFIG;

  window.LiffConfig = { ...selected };
})(window);
