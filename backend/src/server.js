// ไฟล์เริ่มต้นของ Backend: โหลด env, เปิด Express, ผูก routes, และส่ง error เป็น JSON
const path = require("path");

require("dotenv").config({
  path: path.resolve(__dirname, "../.env"),
});

const express = require("express");
const cors = require("cors");
const healthRoutes = require("./routes/healthRoutes");
const pgConnectRoutes = require("./routes/pgConnectRoutes");
const parcelRoutes = require("./routes/parcelRoutes");
const { createPlanningRoutes } = require("./routes/planningRoutes");
const { createAskRoutes } = require("./routes/askRoutes");
const { createAskService } = require("./services/askService");
const { createAskStore } = require("./services/askStore");
const { createAskPhotos, createAskPhotoCleaner } = require("./services/askPhotos");
const { createLineAlerts } = require("./services/lineAlertService");
const { createLineAlertStore } = require("./services/lineAlertStore");
const { createHermesClient } = require("./services/hermesClient");
const database = require("./config/database");
const riceSuitabilityRoutes = require("./routes/riceSuitabilityRoutes");
const locationReportRoutes = require("./routes/locationReportRoutes");
const exploreRoutes = require("./routes/exploreRoutes");
const areaAnalysisRoutes = require("./routes/areaAnalysisRoutes");
const lineRoutes = require("./routes/lineRoutes");
const hazardLayerRoutes = require("./routes/hazardLayerRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const { createAdminRoutes } = require("./routes/adminRoutes");

const port = process.env.PORT || 3000;
function createApp(dependencies = {}) {
const app = express();
const developmentOrigins = [
  "http://localhost",
  "http://127.0.0.1",
  "http://127.0.0.1:5500",
  "http://localhost:5500",
];
const productionOrigins = [
  "https://mapphayaoliff.netlify.app",
];
const configuredOrigins = String(process.env.CORS_ORIGINS || "")
  .split(",")
  .map((value) => value.trim())
  .filter(Boolean);
// อนุญาตเฉพาะ origin ที่ตั้งใจใช้กับงานพัฒนา และ origin จาก CORS_ORIGINS
const allowedOrigins = new Set([
  ...(process.env.NODE_ENV === "production" ? [] : developmentOrigins),
  ...productionOrigins,
  ...configuredOrigins,
]);

// CORS ต้องมาก่อน route ทั้งหมด เพื่อให้ browser อ่าน response ได้จาก origin ที่อนุญาต
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }

      return callback(new Error("Origin is not allowed by CORS"));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Photo-Attempt"],
    exposedHeaders: ["Server-Timing"],
  }),
);
// รับ JSON request body จาก frontend โดยจำกัดขนาดไว้พอเหมาะ
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

// ผูก route หลักของระบบไว้ที่จุดเดียว แล้วให้ controller แยก logic ย่อย
app.use("/api/health", healthRoutes);
app.use("/api/pgconnect", pgConnectRoutes);
app.use("/api/rice-suitability", riceSuitabilityRoutes);
app.use("/api/location-report", locationReportRoutes);
app.use("/api/explore", exploreRoutes);
app.use("/api/area-analysis", areaAnalysisRoutes);
const activeParcelRoutes = dependencies.lineTokenService || dependencies.googleIntegration
  ? parcelRoutes.createParcelRoutes({
    lineTokenService: dependencies.lineTokenService,
    googleIntegration: dependencies.googleIntegration,
  })
  : parcelRoutes;
app.use("/api/parcels", activeParcelRoutes);
app.use("/api/planning", createPlanningRoutes({ lineTokenService: dependencies.lineTokenService }));
const askStore = createAskStore(database);
app.use("/api/ask", createAskRoutes({
  lineTokenService: dependencies.lineTokenService,
  service: dependencies.askService || createAskService({
    store: askStore,
    photos: createAskPhotos({ store: askStore, google: activeParcelRoutes.googleIntegration }),
    hermes: createHermesClient({ url: process.env.HERMES_API_URL, key: process.env.HERMES_API_KEY, route: process.env.HERMES_MODEL_ROUTE }),
  }),
}));
app.use("/api/line", dependencies.lineController
  ? lineRoutes.createLineRoutes(dependencies.lineController)
  : lineRoutes);
app.use("/api/hazard-layers", hazardLayerRoutes);
const activeDashboardRoutes = dashboardRoutes.createDashboardRoutes({
  googleIntegration: activeParcelRoutes.googleIntegration,
  database: dependencies.dashboardDatabase,
  now: dependencies.dashboardNow,
});
app.locals.dashboardService = activeDashboardRoutes.dashboardService;

if (process.env.ADMIN_ENABLED === "true") {
  app.use("/api/admin", createAdminRoutes({
    lineTokenService: dependencies.lineTokenService,
    googleIntegration: dependencies.googleIntegration || activeParcelRoutes.googleIntegration,
    database: dependencies.adminDatabase,
    logger: dependencies.logger,
  }));
}

if (typeof dependencies.registerRoutes === "function") {
  dependencies.registerRoutes(app);
}

app.use((req, res) => {
  res.status(404).json({ error: "Not found" });
});

app.use((err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    success: false,
    error: err.message || "Server error",
  });
});

return app;
}

if (require.main === module) {
  const { createParcelCleanupWorker } = require("./services/parcelCleanupWorker");
  const photoOperations = require("./services/parcelPhotoEditService");
  const cleanupWorker = createParcelCleanupWorker({ google: parcelRoutes.googleIntegration, photoOperations });
  const askPhotoCleaner = createAskPhotoCleaner({ store: createAskStore(database), google: parcelRoutes.googleIntegration });
  const lineAlerts = createLineAlerts({ store: createLineAlertStore(database), loadPlanning: require("./services/planningService").loadPlanning,
    listParcels: (userId) => require("./services/parcelService").listOwnedParcels(userId, { limit: 500 }), pushMessage: require("./services/lineMessagingService").pushMessage });
  const server = createApp().listen(port, () => {
    console.log(`Server is running on port ${port}`);
    cleanupWorker.start();
    askPhotoCleaner.start();
    lineAlerts.start();
  });
  const shutdown = () => {
    cleanupWorker.stop();
    askPhotoCleaner.stop();
    lineAlerts.stop();
    server.close();
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

module.exports = { createApp };
