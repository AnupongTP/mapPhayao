const express = require("express");
const adminAuth = require("../services/adminAuthService");
const { createAdminController } = require("../controllers/adminController");
const { createRequireAdmin } = require("../middleware/requireAdmin");
const { createLineAuthMiddleware } = require("../middleware/lineAuthMiddleware");
const createHttpError = require("../utils/httpError");

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function createAdminRoutes({ database, googleIntegration, requireLineAuth, lineTokenService, logger = console } = {}) {
  const router = express.Router();
  const controller = createAdminController({ database, googleIntegration, logger });
  const lineAuth = requireLineAuth || createLineAuthMiddleware({ lineTokenService });

  router.use(lineAuth);

  router.get("/me", asyncRoute(async (req, res) => {
    const lineUserId = req.lineIdentity?.lineUserId;
    if (typeof lineUserId !== "string" || !lineUserId.trim()) {
      throw createHttpError(401, "กรุณาเข้าสู่ระบบ LINE อีกครั้ง");
    }
    req.adminUser = await adminAuth.findExistingLineUser(database, lineUserId);
    return controller.me(req, res);
  }));

  router.post("/claim", asyncRoute(controller.claim));

  router.use(asyncRoute(async (req, res, next) => {
    const lineUserId = req.lineIdentity?.lineUserId;
    if (typeof lineUserId !== "string" || !lineUserId.trim()) {
      throw createHttpError(401, "กรุณาเข้าสู่ระบบ LINE อีกครั้ง");
    }
    req.adminUser = await adminAuth.findExistingLineUser(database, lineUserId);
    if (!req.adminUser) throw createHttpError(403, "ไม่มีสิทธิ์เข้าถึงส่วนผู้ดูแลระบบ");
    return next();
  }));

  router.use(createRequireAdmin({ database }));
  router.get("/admins", asyncRoute(controller.listAdmins));
  router.post("/invites", asyncRoute(controller.createInvite));
  router.post("/invites/:hash/revoke", asyncRoute(controller.revokeInvite));
  router.delete("/admins/:userId", asyncRoute(controller.removeAdmin));

  router.get("/parcels", asyncRoute(controller.listParcels));
  router.get("/parcels/outlines", asyncRoute(controller.listOutlines));
  router.get("/parcels/overview", asyncRoute(controller.getOverview));
  router.get("/parcels/points", asyncRoute(controller.listPoints));
  router.get("/parcels/:id/images/:index/content", asyncRoute(controller.getParcelImage));
  router.get("/parcels/:id", asyncRoute(controller.getParcel));
  router.patch("/parcels/:id/owner-contact", asyncRoute(controller.updateOwnerContact));
  router.patch("/parcels/:id", asyncRoute(controller.updateParcel));
  router.delete("/parcels/:id", asyncRoute(controller.deleteParcel));

  router.get("/status", asyncRoute(controller.getStatus));
  router.get("/users", asyncRoute(controller.listUsers));
  router.get("/users/:id", asyncRoute(controller.getUser));
  router.patch("/users/:id", asyncRoute(controller.updateUser));
  router.post("/status/jobs/:id/retry", asyncRoute(controller.retryStatusJob));
  router.post("/status/jobs/:id/check-photos", asyncRoute(controller.checkStatusJobPhotos));
  router.post("/status/jobs/:id/close", asyncRoute(controller.closeStatusJob));

  router.get("/log", asyncRoute(controller.listLog));
  router.post("/log/:id/revert", asyncRoute(controller.revertUpdate));

  router.get("/trash", asyncRoute(controller.listTrash));
  router.post("/trash/parcels/:id/restore", asyncRoute(controller.restoreParcel));
  router.post("/trash/parcels/:id/resync-sheet", asyncRoute(controller.resyncParcelSheet));
  router.post("/trash/photos/:key/restore", asyncRoute(controller.restorePhoto));
  router.get("/trash/photos/:key/content", asyncRoute(controller.getTrashPhotoImage));

  router.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status = Number.isInteger(error?.statusCode) ? error.statusCode : 500;
    if (status >= 500) {
      try { logger.error?.("admin-request-failed", { statusCode: 500 }); } catch { /* Logging must not affect the response. */ }
    }
    return res.status(status).json({
      success: false,
      error: status >= 500 ? "ระบบขัดข้อง กรุณาลองใหม่" : error.message,
    });
  });

  return router;
}

module.exports = { createAdminRoutes, asyncRoute };
