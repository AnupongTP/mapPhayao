const adminAuth = require("../services/adminAuthService");
const adminParcels = require("../services/adminParcelService");
const adminLog = require("../services/adminLogService");
const adminTrash = require("../services/adminTrashService");
const adminStatus = require("../services/adminStatusService");
const adminUsers = require("../services/adminUserService");
const defaultDatabase = require("../config/database");
const createHttpError = require("../utils/httpError");

function sendImage(res, stream) {
  res.set({ "Content-Type": "image/webp", "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff" });
  stream.on("error", () => {
    if (!res.headersSent) return res.status(502).end();
    res.destroy();
  });
  stream.pipe(res);
}

function createAdminController({ database, googleIntegration, logger = console } = {}) {
  return {
    async me(req, res) {
      const user = req.adminUser;
      const admin = user ? await adminAuth.getAdmin(database, user.id) : null;
      res.set("Cache-Control", "no-store").json({
        success: true,
        isAdmin: Boolean(admin),
        isOwner: Boolean(admin?.isOwner),
        displayName: user?.displayName || "",
        firstName: user?.firstName || "",
        lastName: user?.lastName || "",
      });
    },

    async claim(req, res) {
      const lineUserId = req.lineIdentity?.lineUserId;
      const user = await adminAuth.findOrCreateClaimUser(database, lineUserId);
      const displayName = typeof req.lineIdentity?.displayName === "string"
        ? req.lineIdentity.displayName.trim().slice(0, 255) : "";
      if (displayName) {
        await (database || defaultDatabase).query(`
          UPDATE app.users SET display_name = $2
          WHERE id = $1 AND display_name IS DISTINCT FROM $2;
        `, [user.id, displayName]);
      }
      const result = await adminAuth.claimCode(database, user.id, req.body?.code);
      res.set("Cache-Control", "no-store").status(201).json({ success: true, ...result });
    },

    async listAdmins(req, res) {
      const [admins, invites] = await Promise.all([
        adminAuth.listAdmins(database),
        adminAuth.listPendingInvites(database),
      ]);
      const currentUserId = req.admin?.userId;
      const listedAdmins = admins.map((admin) => ({
        ...admin,
        isSelf: admin.userId === currentUserId,
      }));
      res.set("Cache-Control", "no-store").json({ success: true, admins: listedAdmins, invites });
    },

    async createInvite(req, res) {
      const result = await adminAuth.createInvite(database, req.admin.userId, req.body?.expiresInDays);
      res.set("Cache-Control", "no-store").status(201).json({ success: true, ...result });
    },

    async revokeInvite(req, res) {
      const result = await adminAuth.revokeInvite(database, req.admin.userId, req.params.hash);
      res.json({ success: true, ...result });
    },

    async removeAdmin(req, res) {
      const result = await adminAuth.removeAdmin(database, req.admin.userId, req.params.userId);
      res.json({ success: true, ...result });
    },

    async listParcels(req, res) {
      const result = await adminParcels.listParcels(database, req.query, googleIntegration);
      res.set("Cache-Control", "no-store").json({ success: true, ...result });
    },

    async listOutlines(req, res) {
      const result = await adminParcels.listOutlines(database, req.query.bbox, req.query);
      res.set("Cache-Control", "no-store").json({ success: true, ...result });
    },

    async getOverview(req, res) {
      const result = await adminParcels.getOverview(database, req.query);
      res.set("Cache-Control", "no-store").json({ success: true, ...result });
    },

    async listPoints(req, res) {
      const result = await adminParcels.listPoints(database, req.query);
      res.set("Cache-Control", "no-store").json({ success: true, ...result });
    },

    async listUsers(req, res) {
      const result = await adminUsers.listUsers(database, req.query);
      res.set("Cache-Control", "no-store").json({ success: true, ...result });
    },

    async getUser(req, res) {
      const result = await adminUsers.getUser(database, req.params.id);
      res.set("Cache-Control", "no-store").json({ success: true, ...result });
    },

    async updateUser(req, res) {
      const result = await adminUsers.updateUser(database, req.admin.userId, req.params.id, req.body, googleIntegration);
      res.set("Cache-Control", "no-store").json({ success: true, ...result });
    },

    async getParcel(req, res) {
      const parcel = await adminParcels.getParcel(req.params.id, database, googleIntegration);
      res.set("Cache-Control", "no-store").json({ success: true, parcel });
    },

    async updateOwnerContact(req, res) {
      const result = await adminParcels.updateOwnerContact(database, req.admin.userId,
        req.params.id, req.body || {});
      res.set("Cache-Control", "no-store").json({ success: true, ...result });
    },

    async getParcelImage(req, res) {
      const stream = await adminParcels.getParcelImageForAdmin(req.params.id,
        req.params.index, googleIntegration, database);
      return sendImage(res, stream);
    },

    async updateParcel(req, res) {
      const result = await adminParcels.updateParcelAsAdmin(req.params.id, req.body || {},
        req.admin.userId, googleIntegration, { database });
      res.set("Cache-Control", "no-store").json({ success: true, ...result });
    },

    async deleteParcel(req, res) {
      const parcel = await adminParcels.getParcel(req.params.id, database || defaultDatabase, null);
      const confirmParcelCode = typeof req.body?.confirmParcelCode === "string"
        ? req.body.confirmParcelCode.trim() : "";
      if (confirmParcelCode !== parcel.parcelCode) throw createHttpError(400, "รหัสแปลงไม่ตรง");
      const result = await adminParcels.deleteParcelAsAdmin(req.params.id,
        req.admin.userId, googleIntegration, { database });
      res.set("Cache-Control", "no-store").json({ success: true, deleted: true,
        mirrorPending: false, ...result });
    },

    async listLog(req, res) {
      const result = await adminLog.listLog(database, req.query);
      res.set("Cache-Control", "no-store").json({ success: true, ...result });
    },

    async revertUpdate(req, res) {
      const result = await adminLog.revertUpdate(database, req.params.id,
        req.admin.userId, googleIntegration, { database });
      res.set("Cache-Control", "no-store").json({ success: true, ...result });
    },

    async listTrash(req, res) {
      const result = await adminTrash.listTrash(database, googleIntegration);
      res.set("Cache-Control", "no-store").json({ success: true, ...result });
    },

    async restoreParcel(req, res) {
      const result = await adminTrash.restoreParcel(database, req.params.id,
        req.admin.userId, googleIntegration);
      res.set("Cache-Control", "no-store").json({ success: true, ...result });
    },

    async resyncParcelSheet(req, res) {
      const result = await adminTrash.resyncParcelSheet(database, req.params.id,
        googleIntegration);
      res.set("Cache-Control", "no-store").json({ success: true, ...result });
    },

    async restorePhoto(req, res) {
      const result = await adminTrash.restorePhoto(database, req.params.key,
        req.admin.userId, googleIntegration);
      res.set("Cache-Control", "no-store").json({ success: true, ...result });
    },

    async getTrashPhotoImage(req, res) {
      const stream = await adminTrash.getTrashPhotoImage(req.params.key, googleIntegration);
      return sendImage(res, stream);
    },

    async getStatus(req, res) {
      const result = await adminStatus.getStatus(database);
      res.set("Cache-Control", "no-store").json({ success: true, ...result });
    },

    async checkStatusJobPhotos(req, res) {
      const result = await adminStatus.checkJobPhotos(database, googleIntegration, req.params.id);
      res.set("Cache-Control", "no-store").json({ success: true, ...result });
    },

    async closeStatusJob(req, res) {
      const result = await adminStatus.closeJob(database, googleIntegration, req.admin.userId, req.params.id);
      res.set("Cache-Control", "no-store").json({ success: true, ...result });
    },

    async retryStatusJob(req, res) {
      const result = await adminStatus.retryJob(database, req.admin.userId, req.params.id);
      res.set("Cache-Control", "no-store").json({ success: true, ...result });
    },
  };
}

module.exports = { createAdminController };
