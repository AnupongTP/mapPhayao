// Runs before anything else on prototype.html: keeps the page on the dev site and
// turns LINE login on there. It leaves the hash alone, because LIFF may still need it.
(function () {
  "use strict";
  const { hostname, pathname, search, hash } = window.location;
  if (!["localhost", "127.0.0.1", "dev--mapphayaoliff.netlify.app"].includes(hostname)) {
    window.location.replace("index.html");
    return;
  }
  const params = new URLSearchParams(search);
  if (hostname === "dev--mapphayaoliff.netlify.app" && params.get("liff") !== "1") {
    params.set("liff", "1");
    window.location.replace(`${pathname}?${params}${hash}`);
  }
})();
