// Controller สำหรับ CRUD แปลงเกษตร ใช้ service คุยกับ PostGIS
const parcelService = require("../services/parcelService");
const appUserService = require("../services/appUserService");
const areaAnalysisService = require("../services/areaAnalysisService");
const parcelImageService = require("../services/parcelImageService");
const parcelPhotoEditService = require("../services/parcelPhotoEditService");
const parcelMirrorService = require("../services/parcelMirrorService");
const createRequests = require("../services/parcelCreateRequestService");
const { diffParcelFields, recordActivity, recordActivityBestEffort } = require("../services/activityLogService");
const db = require("../config/database");
const createHttpError = require("../utils/httpError");
const { performance } = require("node:perf_hooks");
const { isParcelSheetRowMissing, logGoogleFailure, tagGoogleError } = require("../utils/googleError");

const AUTH_REQUIRED_MESSAGE = "LINE authentication required";
const INTERNAL_ERROR_MESSAGE = "Server error";

function getLineUserId(req) {
  const lineUserId = typeof req.lineIdentity?.lineUserId === "string"
    ? req.lineIdentity.lineUserId.trim()
    : "";

  if (!lineUserId) {
    throw createHttpError(401, AUTH_REQUIRED_MESSAGE);
  }

  return lineUserId;
}

async function resolveAppUser(req) {
  const user = await appUserService.findOrCreateLineUser(getLineUserId(req));
  await appUserService.updateVerifiedDisplayName(user.id, req.lineIdentity.displayName);
  return user;
}

async function syncParcelMirror(req, parcelId, operation, appUser, lockedDatabase) {
  const google = req.googleIntegration;
  if (!google?.enabled) return false;
  let completed = false;
  await parcelMirrorService.bestEffortMirror("parcel", operation, { parcelId }, async () => {
    const user = appUser || await resolveAppUser(req);
    const mirror = async (database) => {
      if (operation === "update") await parcelPhotoEditService.assertNoSavedEdit(parcelId, database);
      await parcelMirrorService.mirrorUser(user.id, google, database);
      await parcelMirrorService.mirrorParcel(parcelId, google, database);
    };
    if (lockedDatabase) {
      await mirror(lockedDatabase);
    } else if (operation === "update") {
      await parcelService.withParcelMutationLock(parcelId, mirror);
    } else {
      await mirror();
    }
    completed = true;
  });
  return completed;
}

function handleParcelError(error, next, parcelId) {
  if (error?.googleStage) logGoogleFailure("google-parcel-operation-failed", error, { parcelId });
  if (error.statusCode) {
    return next(error);
  }

  return next(createHttpError(500, INTERNAL_ERROR_MESSAGE));
}

async function createParcel(req, res, next) {
  res.set("Cache-Control", "no-store");
  try {
    let replayed = false;
    const parcel = await parcelService.createParcel(req.body || {}, {
      lineUserId: getLineUserId(req),
      onReplay: () => { replayed = true; },
    });
    let mirrorPending;
    if (req.body?.clientRequestId) {
      // Resolve before holding a pool connection: resolving via shared db.query
      // from inside the lock can deadlock when every pool client is occupied.
      const appUser = req.googleIntegration?.enabled ? await resolveAppUser(req) : undefined;
      mirrorPending = true;
      await parcelService.withParcelMutationLock(parcel.id, async client => {
        if (await createRequests.isMirrorComplete(parcel.id, req.body.clientRequestId, client)) {
          mirrorPending = false;
          return;
        }
        if (await syncParcelMirror(req, parcel.id, "create", appUser, client)) {
          await createRequests.markMirrorComplete(parcel.id, req.body.clientRequestId, client);
          mirrorPending = false;
        }
      });
    } else {
      await syncParcelMirror(req, parcel.id, "create");
    }
    return res.status(replayed ? 200 : 201).json({
      success: true,
      parcel,
      ...(mirrorPending === undefined ? {} : { mirrorPending }),
    });
  } catch (error) {
    return handleParcelError(error, next);
  }
}

async function getCreateRequest(req, res, next) {
  res.set("Cache-Control", "no-store");
  try {
    const key = createRequests.validateClientRequestId(req.params.clientRequestId);
    const user = await resolveAppUser(req);
    const result = await createRequests.findOwnedCreateResult(user.id, key);
    if (result.kind === "missing") throw createRequests.requestError(404, "CREATE_REQUEST_NOT_FOUND", "Create request not found");
    if (result.kind === "deleted") throw createRequests.requestError(410, "CREATE_REQUEST_PARCEL_DELETED", "Created parcel was deleted");
    return res.status(200).json({ success: true, parcel: result.parcel, mirrorPending: result.mirrorPending });
  } catch (error) { return handleParcelError(error, next); }
}

async function getParcel(req, res, next) {
  try {
    const appUser = await resolveAppUser(req);
    const parcel = await parcelService.getOwnedParcelById(req.params.parcelId, appUser.id);
    parcel.images = await parcelImageService.listOwnedImages(parcel.id, appUser.id, req.googleIntegration);
    return res.status(200).json({
      success: true,
      parcel,
    });
  } catch (error) {
    return handleParcelError(error, next, req.params.parcelId);
  }
}

async function suggestParcelName(req, res, next) {
  res.set("Cache-Control", "no-store");
  try {
    const parcelName = await parcelService.suggestParcelName(getLineUserId(req));
    return res.status(200).json({ success: true, parcelName });
  } catch (error) {
    return handleParcelError(error, next);
  }
}

async function getProfile(req, res, next) {
  res.set("Cache-Control", "no-store");
  try {
    const user = await resolveAppUser(req);
    res.json({ success: true, profile: await appUserService.getProfile(user.id) });
  } catch (error) { handleParcelError(error, next); }
}

async function saveProfile(req, res, next) {
  res.set("Cache-Control", "no-store");
  try {
    const user = await resolveAppUser(req);
    const profile = await appUserService.saveProfile(user.id, req.body || {});
    await parcelMirrorService.bestEffortMirror("user", "profile-update", {}, () =>
      parcelMirrorService.mirrorUser(user.id, req.googleIntegration));
    res.json({ success: true, profile });
  } catch (error) { handleParcelError(error, next); }
}

async function listNearby(req, res, next) {
  res.set("Cache-Control", "no-store");
  try {
    const user = await resolveAppUser(req);
    res.json({ success: true, ...await parcelService.listNearbyOutlines(user.id, req.query.bbox) });
  } catch (error) { handleParcelError(error, next); }
}

async function listParcels(req, res, next) {
  try {
    const appUser = await resolveAppUser(req);
    const parcels = await parcelService.listOwnedParcels(appUser.id, {
      limit: req.query.limit,
    });
    return res.status(200).json({
      success: true,
      parcels,
    });
  } catch (error) {
    return handleParcelError(error, next);
  }
}

async function updateParcel(req, res, next) {
  try {
    const appUser = await resolveAppUser(req);
    const parcel = await parcelService.withParcelMutationLock(req.params.parcelId, async (client) => {
      await parcelPhotoEditService.assertNoSavedEdit(req.params.parcelId, client);
      await client.query("BEGIN");
      let updated;
      try {
        const before = await parcelService.getOwnedParcelById(req.params.parcelId, appUser.id, client);
        updated = await parcelService.updateOwnedParcel(req.params.parcelId, req.body || {}, appUser.id, client);
        const changes = diffParcelFields(before, updated);
        if (changes) await recordActivity(client, { actorUserId: appUser.id, actorKind: "farmer",
          action: "parcel.update", parcel: { id: updated.id, parcelCode: updated.parcelCode,
            parcelName: updated.parcelName, ownerUserId: appUser.id }, changes });
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
      await syncParcelMirror(req, updated.id, "update", appUser, client);
      return updated;
    });
    return res.status(200).json({
      success: true,
      parcel,
    });
  } catch (error) {
    return handleParcelError(error, next);
  }
}

async function deleteParcel(req, res, next) {
  try {
    const appUser = await resolveAppUser(req);
    const google = req.googleIntegration;
    if (!google?.enabled) throw createHttpError(503, "ยังไม่ได้ตั้งค่าบริการรูปภาพแปลง");
    const { jobId, fileIds } = await parcelService.withParcelMutationLock(req.params.parcelId, async (client) => {
      const parcel = await parcelService.getOwnedParcelById(req.params.parcelId, appUser.id, client);
      await parcelPhotoEditService.assertNoSavedEdit(req.params.parcelId, client);
      let fileIds = [];
      try {
        const previous = await parcelImageService.getOwnedImageFiles(req.params.parcelId, appUser.id, google, client);
        fileIds = previous.fileIds;
      } catch (error) {
        if (!isParcelSheetRowMissing(error) && (error?.isSheetReadFailure !== true ||
          !["sheets-read", "sheets-header-check"].includes(error?.googleStage))) throw error;
        logGoogleFailure("parcel-cleanup-metadata-unavailable", error, { parcelId: parcel.id });
      }
      const jobId = await parcelService.deleteOwnedParcel(req.params.parcelId, appUser.id,
        { parcelCode: parcel.parcelCode, fileIds }, client);
      return { jobId, fileIds };
    });
    console.info("parcel-cleanup-job-created", { parcelId: req.params.parcelId, jobId,
      remainingFiles: fileIds.length });
    return res.status(200).json({
      success: true,
    });
  } catch (error) {
    if (error?.googleStage) {
      logGoogleFailure("parcel-cleanup-metadata-failed", error, { parcelId: req.params.parcelId });
      return next(createHttpError(503, "ไม่สามารถเตรียมข้อมูลลบรูปภาพแปลงได้"));
    }
    return handleParcelError(error, next, req.params.parcelId);
  }
}

async function uploadImage(req, res, next) {
  try {
    const appUser = await resolveAppUser(req);
    const image = await parcelService.withParcelMutationLock(req.params.parcelId, (client) =>
      parcelPhotoEditService.assertNoSavedEdit(req.params.parcelId, client).then(() =>
        parcelImageService.uploadOwnedImage(req.params.parcelId, appUser.id, req.file,
        req.googleIntegration, req.body?.clientPhotoId, client,
        (stage) => {
          if (["SHEET_PREFLIGHT_COMPLETE", "DRIVE_UPLOAD_COMPLETE", "SHEET_UPDATE_COMPLETE"].includes(stage)) {
            req.uploadDiagnostic.logStage?.(stage);
          } else {
            req.uploadDiagnostic.stage = stage;
            req.uploadDiagnostic.logStage?.(stage);
          }
        },
        (name, ms) => {
          if (["sharpMs", "sheetPreflightMs", "appsScriptMs", "sheetUpdateMs"].includes(name) &&
            Number.isFinite(ms) && ms >= 0) {
            req.uploadDiagnostic.timings[name] = Math.round(ms * 10) / 10;
          }
        })));
    try {
      const parcel = await parcelService.getOwnedParcelById(req.params.parcelId, appUser.id);
      await recordActivityBestEffort(db, { actorUserId: appUser.id, actorKind: "farmer",
        action: "parcel.photos_add", parcel: { id: parcel.id, parcelCode: parcel.parcelCode,
          parcelName: parcel.parcelName, ownerUserId: appUser.id }, photoCount: 1 });
    } catch {
      console.warn("activity-log-write-failed", { action: "parcel.photos_add", parcelId: req.params.parcelId });
    }
    req.uploadDiagnostic.stage = "UPLOAD_COMPLETE";
    req.uploadDiagnostic.logTiming?.();
    req.uploadDiagnostic.logCompleted?.();
    return res.status(201).json({ success: true, image,
      stage: "UPLOAD_COMPLETE", requestId: req.uploadDiagnostic.requestId });
  } catch (error) {
    return next(error);
  }
}

async function beginPhotoEdit(req, res, next) {
  try {
    const user = await resolveAppUser(req);
    const operation = await parcelPhotoEditService.beginSavedEdit(req.params.parcelId,
      user.id, req.body || {}, req.googleIntegration);
    return res.status(201).json({ success: true, operation });
  } catch (error) { return handleParcelError(error, next, req.params.parcelId); }
}

async function getPhotoEdit(req, res, next) {
  try {
    const user = await resolveAppUser(req);
    const operation = await parcelPhotoEditService.getOwnedOperation(req.params.parcelId,
      user.id, req.params.operationId);
    return res.status(200).json({ success: true, operation: parcelPhotoEditService.publicOperation(operation) });
  } catch (error) { return handleParcelError(error, next, req.params.parcelId); }
}

async function uploadPhotoEditImage(req, res, next) {
  try {
    const user = await resolveAppUser(req);
    const image = await parcelPhotoEditService.uploadSavedEditImage(req.params.parcelId,
      user.id, req.params.operationId, req.body?.clientPhotoId, req.file, req.googleIntegration);
    return res.status(201).json({ success: true, image, stage: "UPLOAD_COMPLETE",
      requestId: req.uploadDiagnostic.requestId });
  } catch (error) { return next(error); }
}

async function finalizePhotoEdit(req, res, next) {
  try {
    const user = await resolveAppUser(req);
    const operation = await parcelPhotoEditService.finalizeSavedEdit(req.params.parcelId,
      user.id, req.params.operationId, req.googleIntegration);
    return res.status(200).json({ success: true, operation });
  } catch (error) {
    if (error.photoSetCommitted) {
      return res.status(503).json({ success: false,
        error: "รูปภาพได้รับการบันทึกแล้ว แต่ข้อมูลแปลงยังบันทึกไม่สมบูรณ์ กรุณากดบันทึกอีกครั้ง",
        outcome: "PHOTO_SET_COMMITTED_METADATA_PENDING" });
    }
    return handleParcelError(error, next, req.params.parcelId);
  }
}

async function getImageContent(req, res, next) {
  const started = performance.now();
  try {
    const appUser = await resolveAppUser(req);
    const fileId = await parcelImageService.getOwnedImageFileId(
      req.params.parcelId, req.params.imageId, appUser.id, req.googleIntegration,
    );
    if (!req.googleIntegration?.enabled) {
      throw createHttpError(503, "ยังไม่ได้ตั้งค่าบริการรูปภาพแปลง");
    }
    const ownershipEnd = performance.now();
    const stream = await req.googleIntegration.getImage(fileId);
    const providerEnd = performance.now();
    const duration = (start, end) => Math.max(0, end - start).toFixed(1);
    res.set({ "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      "Server-Timing": `ownership;dur=${duration(started, ownershipEnd)}, ` +
        `provider;dur=${duration(ownershipEnd, providerEnd)}, backend;dur=${duration(started, providerEnd)}` });
    stream.on("error", (error) => {
      logGoogleFailure("google-parcel-operation-failed", tagGoogleError(error, "drive-read"),
        { parcelId: req.params.parcelId });
      res.destroy();
    });
    return stream.pipe(res);
  } catch (error) {
    return handleParcelError(error, next, req.params.parcelId);
  }
}

async function analyzeParcel(req, res, next) {
  try {
    const appUser = await resolveAppUser(req);
    const analysisInput = await parcelService.getOwnedParcelAnalysisInput(
      req.params.parcelId,
      appUser.id,
    );
    const analysis = await areaAnalysisService.analyzePolygon({
      name: analysisInput.name,
      geometry: analysisInput.geometry,
    });

    return res.status(200).json(analysis);
  } catch (error) {
    return handleParcelError(error, next);
  }
}

module.exports = {
  getCreateRequest,
  getProfile, saveProfile, listNearby,
  suggestParcelName,
  createParcel,
  getParcel,
  listParcels,
  updateParcel,
  deleteParcel,
  analyzeParcel,
  uploadImage,
  beginPhotoEdit,
  getPhotoEdit,
  uploadPhotoEditImage,
  finalizePhotoEdit,
  getImageContent,
  _private: {
    getLineUserId,
    resolveAppUser,
    handleParcelError,
  },
};
