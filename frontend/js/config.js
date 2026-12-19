// ไฟล์ตั้งค่ากลางของ frontend: API, จุดเริ่มแผนที่, และข้อมูลอ้างอิง
(function (window) {
  const hostname = window.location.hostname;

  const isLocal =
    hostname === "localhost" ||
    hostname === "127.0.0.1";

  const localApiBaseUrl = "http://localhost:3000/api";
  const renderApiBaseUrl = "https://mapphayao-backend.onrender.com/api";
  const e2eApiBaseUrl = isLocal && window.__MAP_PHAYAO_E2E_CONFIG__?.apiBaseUrl;
  const safeE2eApiBaseUrl = typeof e2eApiBaseUrl === "string"
    && /^http:\/\/127\.0\.0\.1:\d+\/api$/.test(e2eApiBaseUrl)
    ? e2eApiBaseUrl
    : null;
  const floodRasterTileUrl = isLocal
    ? `http://${hostname}/flood-tiles-lab/tiles_v1/{z}/{x}/{y}.png`
    : "https://hjpahmeirvyrmvkstxqr.supabase.co/storage/v1/object/public/flood-raster-tiles/v1/{z}/{x}/{y}.png";

  window.AppConfig = {
    apiBaseUrl: isLocal
      ? (safeE2eApiBaseUrl || localApiBaseUrl)
      : renderApiBaseUrl,

    features: {
      enableFloodRasterPopup: false,
    },

    map: {
      center: [19.0290389, 99.8906438],
      zoom: 15,
      maxZoom: 19,
    },

    data: {
      floodRasterTileUrl,
      thailandProvinceGeoJson: "data/thailand_province.geojson",

      layers: {
        amphoe: "data/layers/amphoe.geojson",
        tambon: "data/layers/tambon.geojson",
        basinMain: "data/layers/basin_main.geojson",
        subBasinDisplay: "data/layers/sub_basin_display.geojson",
        stream: "data/layers/stream_display.geojson",
        irrigationCanal: "data/layers/irrigation_canal.geojson",
        ricePotential: "data/layers/rice_potential_display.geojson",
        maizePotential: "data/layers/maize_potential_display.geojson",
      },
    },
  };
})(window);
