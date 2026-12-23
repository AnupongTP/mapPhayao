(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && root.document && root.ProtoData) {
    root.ProtoLive = api.createLive({
      fetchImpl: root.fetch ? root.fetch.bind(root) : null,
      storage: (() => { try { return root.localStorage; } catch { return null; } })(),
      now: () => new Date(),
      data: root.ProtoData,
    });
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const PREFIX = "farmtech.prototype.live.v1.";
  const HOUR = 3600000;
  const TTL = { forecast: 3 * HOUR, history: 30 * 24 * HOUR, prices: 12 * HOUR, markets: 12 * HOUR, snapshot: 12 * HOUR };
  const SNAPSHOT_URL = "data/prototype/prices.json";
  const PRODUCT_NAMES = Object.freeze({
    rice_jasmine: "ข้าวเปลือกเจ้าหอมมะลิ ความชื้น 15",
    rice_white: "ข้าวเปลือกเจ้า ความชื้น 15",
    maize_feed: "ข้าวโพดเลี้ยงสัตว์เมล็ด ความชื้น 14.5%",
  });
  const MARKET_PRODUCT = "ข้าวโพดเลี้ยงสัตว์ ความชื้น 14.5%";
  const SOURCES = Object.freeze({
    forecast: { label: "Open-Meteo", url: "https://open-meteo.com/", license: "CC BY 4.0" },
    history: { label: "NASA POWER", url: "https://power.larc.nasa.gov/", license: "NASA open data" },
    prices: { label: "สศก.", url: "https://catalog.oae.go.th/", license: "CC BY-NC" },
    markets: { label: "สศก. ราคารายจุดรับซื้อ", url: "https://catalog.oae.go.th/", license: "CC BY-NC" },
    snapshot: { label: "สศก.", url: "https://catalog.oae.go.th/", license: "CC BY-NC" },
  });
  const NABC = "https://agriapi.nabc.go.th/api";

  function round(value, digits) {
    const factor = 10 ** digits;
    return Math.round(Number(value) * factor) / factor;
  }

  function forecastUrl(lat, lon) {
    return `https://api.open-meteo.com/v1/forecast?latitude=${round(lat, 4)}&longitude=${round(lon, 4)}`
      + "&daily=precipitation_sum,precipitation_probability_max&timezone=Asia%2FBangkok&forecast_days=7";
  }

  function historyUrl(lat, lon) {
    return `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=PRECTOTCORR&community=AG&longitude=${round(lon, 4)}`
      + `&latitude=${round(lat, 4)}&start=20160101&end=20251231&format=JSON`;
  }

  function priceUrl(kind, productName) {
    return `${NABC}/${kind}-prices/product?product_name=${encodeURIComponent(productName)}&page=1`;
  }

  function parseForecast(body) {
    const daily = body?.daily;
    if (!daily || !Array.isArray(daily.time) || daily.time.length < 7) throw new Error("forecast shape");
    return daily.time.slice(0, 7).map((date, index) => ({
      date,
      mm: Number(daily.precipitation_sum?.[index]) || 0,
      pct: Number.isFinite(Number(daily.precipitation_probability_max?.[index])) ? Number(daily.precipitation_probability_max[index]) : null,
    }));
  }

  function parseHistory(body) {
    const map = body?.properties?.parameter?.PRECTOTCORR;
    if (!map || typeof map !== "object" || Object.keys(map).length < 3000) throw new Error("history shape");
    return map;
  }

  function nabcRows(body) {
    const rows = body?.data;
    if (!Array.isArray(rows) || !rows.length) throw new Error("empty price data");
    return rows;
  }

  function toTon(row) {
    const value = Number(row.value);
    return /กก/.test(String(row.unit || "")) ? Math.round(value * 1000 * 100) / 100 : value;
  }

  function parseMonthly(body) {
    const rows = nabcRows(body)
      .map((row) => ({ yearTh: Number(row.year_th), month: Number(row.month), value: toTon(row) }))
      .filter((row) => Number.isFinite(row.value) && row.yearTh && row.month)
      .sort((a, b) => (b.yearTh - a.yearTh) || (b.month - a.month))
      .slice(0, 12)
      .reverse();
    if (!rows.length) throw new Error("empty monthly");
    return rows;
  }

  function parseWeekly(body) {
    const row = nabcRows(body)
      .map((item) => ({ yearTh: Number(item.year_th), month: Number(item.month), week: Number(item.week), value: toTon(item) }))
      .filter((item) => Number.isFinite(item.value))
      .sort((a, b) => (b.yearTh - a.yearTh) || (b.month - a.month) || (b.week - a.week))[0];
    if (!row) throw new Error("empty weekly");
    return row;
  }

  function parseMarkets(body) {
    const latest = new Map();
    for (const row of nabcRows(body)) {
      const price = Number(row.day_price);
      if (!row.market_name || !Number.isFinite(price) || !/^\d{4}-\d{2}-\d{2}$/.test(String(row.data_date))) continue;
      const current = latest.get(row.market_name);
      if (!current || row.data_date > current.date) {
        latest.set(row.market_name, { market: row.market_name, province: row.province || "", priceTon: Math.round(price * 1000), date: row.data_date });
      }
    }
    const list = [...latest.values()].sort((a, b) => (b.date.localeCompare(a.date)) || a.market.localeCompare(b.market, "th"));
    if (!list.length) throw new Error("empty markets");
    return list;
  }

  function createLive({ fetchImpl, storage, now = () => new Date(), data = {}, timeoutMs = 8000, maxInFlight = 4 } = {}) {
    let degraded = false;
    let inFlight = 0;
    const queue = [];

    function readCache(key) {
      try {
        const raw = storage?.getItem(PREFIX + key);
        return raw ? JSON.parse(raw) : null;
      } catch { return null; }
    }

    function writeCache(key, value) {
      try { storage?.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* quota or private mode */ }
    }

    function clearCache() {
      try {
        const keys = [];
        for (let index = 0; index < (storage?.length || 0); index += 1) {
          const key = storage.key(index);
          if (key && key.startsWith(PREFIX)) keys.push(key);
        }
        keys.forEach((key) => storage.removeItem(key));
      } catch { /* storage unavailable */ }
    }

    function acquire() {
      if (inFlight < maxInFlight) { inFlight += 1; return Promise.resolve(); }
      return new Promise((resolve) => queue.push(resolve));
    }

    function release() {
      const next = queue.shift();
      if (next) next(); else inFlight -= 1;
    }

    async function fetchJson(url) {
      if (typeof fetchImpl !== "function") throw new Error("fetch unavailable");
      await acquire();
      const controller = typeof AbortController === "function" ? new AbortController() : null;
      let timer;
      try {
        const timeout = new Promise((_, reject) => {
          timer = setTimeout(() => { controller?.abort(); reject(new Error("timeout")); }, timeoutMs);
        });
        const response = await Promise.race([fetchImpl(url, { signal: controller?.signal, headers: { Accept: "application/json" } }), timeout]);
        if (!response || !response.ok) throw new Error(`HTTP ${response?.status}`);
        return await Promise.race([response.json(), timeout]);
      } finally {
        clearTimeout(timer);
        release();
      }
    }

    const dayKey = (value) => { const day = new Date(value); return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`; };

    // A forecast kept from before midnight still holds yesterday: those days are over.
    function usableEntry(kind, entry) {
      if (kind !== "forecast" || !entry) return entry;
      const days = (Array.isArray(entry.data) ? entry.data : []).filter((day) => day.date >= dayKey(now()));
      return days.length ? { ...entry, data: days } : null;
    }

    async function cached(kind, key, demoValue, load) {
      const source = SOURCES[kind];
      if (degraded) return { status: "demo", data: demoValue, fetchedAt: null, source };
      const entry = usableEntry(kind, readCache(key));
      const fresh = entry && now().getTime() - entry.fetchedAt < TTL[kind]
        && (kind !== "forecast" || dayKey(entry.fetchedAt) === dayKey(now()));
      if (fresh) return { status: "cached", data: entry.data, fetchedAt: entry.fetchedAt, source };
      try {
        const value = await load();
        const fetchedAt = now().getTime();
        writeCache(key, { data: value, fetchedAt });
        return { status: "live", data: value, fetchedAt, source };
      } catch {
        if (entry) return { status: "cached", data: entry.data, fetchedAt: entry.fetchedAt, source };
        return { status: "demo", data: demoValue, fetchedAt: null, source };
      }
    }

    function demoForecast() {
      const start = now();
      return (data.forecastDemo || []).slice(0, 7).map((item, index) => {
        const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
        const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
        return { date, mm: item.mm, pct: item.pct };
      });
    }

    function demoPrices(commodityId) {
      const series = data.prices?.[commodityId]?.series || [];
      return { monthly: series.map((value) => ({ yearTh: null, month: null, value })), weekly: null };
    }

    const coordKey = (lat, lon) => `${round(lat, 2)},${round(lon, 2)}`;
    let snapshotPromise = null;

    function loadSnapshot() {
      if (!snapshotPromise) {
        snapshotPromise = cached("snapshot", "snapshot", null, async () => {
          const body = await fetchJson(SNAPSHOT_URL);
          const fetchedAtMs = Date.parse(body?.fetchedAt);
          if (!body?.products || !Number.isFinite(fetchedAtMs)) throw new Error("snapshot shape");
          return { ...body, fetchedAtMs };
        }).then((result) => { if (result.status === "demo") snapshotPromise = null; return result; });
      }
      return snapshotPromise;
    }

    return Object.freeze({
      getForecast(lat, lon) {
        return cached("forecast", `forecast.${coordKey(lat, lon)}`, demoForecast(), async () => parseForecast(await fetchJson(forecastUrl(lat, lon))));
      },
      getRainHistory(lat, lon) {
        return cached("history", `history.${coordKey(lat, lon)}`, null, async () => parseHistory(await fetchJson(historyUrl(lat, lon))));
      },
      async getPrices(commodityId) {
        const demo = { status: "demo", data: demoPrices(commodityId), fetchedAt: null, source: SOURCES.prices };
        if (!PRODUCT_NAMES[commodityId]) return demo;
        const snapshot = await loadSnapshot();
        const product = snapshot.data?.products?.[commodityId];
        if (snapshot.status === "demo" || !product?.monthly?.length) return demo;
        return { status: "snapshot", data: { monthly: product.monthly, weekly: product.weekly || null }, fetchedAt: snapshot.data.fetchedAtMs, source: SOURCES.prices };
      },
      async getMarketPrices(commodityId) {
        const demo = { status: "demo", data: [], fetchedAt: null, source: SOURCES.markets };
        if (commodityId !== "maize_feed") return demo;
        const snapshot = await loadSnapshot();
        const markets = snapshot.data?.markets?.[commodityId];
        if (snapshot.status === "demo" || !Array.isArray(markets) || !markets.length) return demo;
        return { status: "snapshot", data: markets, fetchedAt: snapshot.data.fetchedAtMs, source: SOURCES.markets };
      },
      clearCache() { snapshotPromise = null; clearCache(); },
      setDegraded(value) { if (degraded !== Boolean(value)) snapshotPromise = null; degraded = Boolean(value); },
    });
  }

  return Object.freeze({
    PREFIX, TTL, SNAPSHOT_URL, PRODUCT_NAMES, MARKET_PRODUCT, SOURCES, createLive, forecastUrl, historyUrl, priceUrl,
    parseForecast, parseHistory, parseMonthly, parseWeekly, parseMarkets,
  });
});
