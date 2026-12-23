// Questions to the AI. The browser never talks to Hermes and never sees its key.
// Order matters: login, then who may ask, and only then the photos are read.
const express = require("express");
const multer = require("multer");
const appUserService = require("../services/appUserService");
const { createLineAuthMiddleware } = require("../middleware/lineAuthMiddleware");
const { askError } = require("../services/askStore");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FIELDS = new Set(["clientMessageId", "parcelId", "text"]);
const parseForm = multer({ storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024, files: 3, fields: 3, fieldSize: 16 * 1024 } }).array("images", 3);

// Photos wait in memory while they upload and decode, so only a few large requests at a time.
const MAX_LARGE = 4;
const LARGE_BYTES = 1024 * 1024;
let largeRequests = 0;

const badRequest = () => askError(400, "ASK_REQUEST", "ข้อมูลที่ส่งมาไม่ถูกต้อง");

function readUuid(value, { optional = false } = {}) {
  if (optional && (value === undefined || value === "")) return null;
  if (typeof value !== "string" || !UUID.test(value)) throw badRequest();
  return value.toLowerCase();
}

const readUpload = (req, res) => new Promise((resolve, reject) => {
  parseForm(req, res, (error) => {
    if (!error) return resolve();
    if (error.code === "LIMIT_FILE_SIZE") return reject(askError(413, "ASK_PHOTO", "รูปภาพมีขนาดใหญ่เกิน 12 MB"));
    return reject(badRequest());
  });
});

function holdLarge(req, res) {
  if (Number(req.get("content-length")) <= LARGE_BYTES) return;
  if (largeRequests >= MAX_LARGE) throw askError(429, "ASK_BUSY", "ตอนนี้มีคนถามเยอะ");
  largeRequests += 1;
  res.once("close", () => { largeRequests -= 1; });
}

function createAskRoutes({ lineTokenService, service }) {
  const router = express.Router();

  const handle = (work, { needsAccess = true, status = 200 } = {}) => async (req, res) => {
    try {
      const user = await appUserService.findOrCreateLineUser(req.lineIdentity.lineUserId);
      if (needsAccess && service.access(user.id) !== "on") throw askError(403, "ASK_CLOSED", "ยังไม่เปิดให้ใช้");
      const result = await work(user.id, req, res);
      if (res.headersSent) return;
      res.status(status).json({ success: true, ...result });
    } catch (error) {
      if (error?.statusCode && error.statusCode < 500) {
        res.status(error.statusCode).json({ success: false, error: error.message, ...(error.code ? { code: error.code } : {}) });
        return;
      }
      console.error("ask-request-failed", { method: req.method, code: error?.code || "unknown" });
      res.status(500).json({ success: false, error: "ระบบถามขัดข้อง กรุณาลองใหม่" });
    }
  };

  router.use((req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
  router.use(createLineAuthMiddleware({ lineTokenService }));

  const upload = (work) => handle(async (userId, req, res) => {
    holdLarge(req, res);
    await readUpload(req, res);
    return work(userId, req);
  }, { status: 202 });

  router.get("/thread", handle((userId, req) =>
    service.getThread(userId, readUuid(req.query.parcelId, { optional: true })), { needsAccess: false }));
  router.delete("/thread", handle((userId, req) =>
    service.clear(userId, readUuid(req.query.parcelId, { optional: true }))));
  router.get("/photos/:id", handle(async (userId, req, res) => {
    const bytes = await service.photo(userId, readUuid(req.params.id));
    res.set({ "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff" }).send(bytes);
  }));
  router.post("/questions", upload((userId, req) => {
    const body = req.body || {};
    if (Object.keys(body).some((key) => !FIELDS.has(key)) || (body.text !== undefined && typeof body.text !== "string")) throw badRequest();
    return service.ask(userId, { clientMessageId: readUuid(body.clientMessageId),
      parcelId: readUuid(body.parcelId, { optional: true }), text: body.text || "", files: req.files || [] });
  }));
  router.post("/questions/:id/retry", upload((userId, req) =>
    service.retry(userId, readUuid(req.params.id), req.files || [])));
  router.put("/questions/:id/rating", handle((userId, req) => {
    const rating = req.body?.rating;
    if (!["good", "bad", null].includes(rating)) throw badRequest();
    return service.rate(userId, readUuid(req.params.id), rating);
  }));
  return router;
}

module.exports = { createAskRoutes };
