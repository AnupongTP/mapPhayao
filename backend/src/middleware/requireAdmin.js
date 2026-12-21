const adminAuthService = require("../services/adminAuthService");
const createHttpError = require("../utils/httpError");

function createRequireAdmin({ database } = {}) {
  return async function requireAdmin(req, res, next) {
    try {
      const userId = req.adminUser?.id;
      if (!userId) throw createHttpError(403, "ไม่มีสิทธิ์เข้าถึงส่วนผู้ดูแลระบบ");
      const admin = await adminAuthService.getAdmin(database, userId);
      if (!admin) throw createHttpError(403, "ไม่มีสิทธิ์เข้าถึงส่วนผู้ดูแลระบบ");
      req.admin = { userId: admin.userId, isOwner: admin.isOwner };
      return next();
    } catch (error) {
      return next(error);
    }
  };
}

module.exports = { createRequireAdmin };
