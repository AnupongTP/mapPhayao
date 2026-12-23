// Planting plans and field work. Login is the same verified LINE identity as parcels.
const express = require("express");
const appUserService = require("../services/appUserService");
const planningService = require("../services/planningService");
const { createLineAuthMiddleware } = require("../middleware/lineAuthMiddleware");
const { lineAlertAccess } = require("../services/lineAlertService");
const createHttpError = require("../utils/httpError");

function createPlanningRoutes({ lineTokenService, database } = {}) {
  const router = express.Router();
  const handle = (work) => async (req, res, next) => {
    try {
      const lineUserId = req.lineIdentity?.lineUserId;
      if (typeof lineUserId !== "string" || !lineUserId.trim()) throw createHttpError(401, "LINE authentication required");
      const user = await appUserService.findOrCreateLineUser(lineUserId);
      res.json({ success: true, ...await work(user.id, req) });
    } catch (error) {
      if (error?.statusCode) return next(error);
      console.error("planning-request-failed", { method: req.method, code: error?.code || "unknown" });
      return next(createHttpError(500, "ระบบบันทึกแผนขัดข้อง กรุณาลองใหม่"));
    }
  };

  router.use((req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
  router.use(createLineAuthMiddleware({ lineTokenService }));

  router.get("/", handle(async (userId) =>
    ({ ...await planningService.loadPlanning(userId, database), lineAlerts: lineAlertAccess(process.env, userId) })));
  router.put("/parcels/:parcelId/cycle", handle(async (userId, req) =>
    ({ cycle: await planningService.saveCycle(userId, req.params.parcelId, req.body, database) })));
  router.post("/parcels/:parcelId/cycle/close", handle((userId, req) =>
    planningService.closeCycle(userId, req.params.parcelId, req.body, database)));
  router.put("/activities/:id", handle(async (userId, req) =>
    ({ activity: await planningService.saveActivity(userId, req.params.id, req.body, database) })));
  router.delete("/activities/:id", handle((userId, req) =>
    planningService.deleteActivity(userId, req.params.id, database)));
  router.put("/settings", handle(async (userId, req) =>
    ({ settings: await planningService.saveSettings(userId, req.body, database) })));
  router.put("/survey", handle((userId, req) => planningService.saveSurvey(userId, req.body, database)));
  router.put("/contact", handle(async (userId, req) =>
    ({ contact: await planningService.saveContact(userId, req.body, database) })));
  return router;
}

module.exports = { createPlanningRoutes };
