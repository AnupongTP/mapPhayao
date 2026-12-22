const { Readable } = require("node:stream");
const createHttpError = require("../utils/httpError");
const { atGoogleStage, tagGoogleError } = require("../utils/googleError");
const { createAppsScriptDriveBridge } = require("./appsScriptDriveBridge");
const { createServiceAccountDriveRead } = require("./serviceAccountDriveRead");

const SPREADSHEET_TABS = Object.freeze({ users: "users", parcels: "parcels" });
const USER_HEADERS = Object.freeze(["user_id", "display_name", "created_at", "updated_at", "first_name", "last_name"]);
const PARCEL_HEADERS = Object.freeze([
  "user_id", "display_name", "parcel_code", "parcel_name", "crop", "variety",
  "planting_date", "Coordinate", "geometry", "area_m2", "area_rai",
  "Image", "LinkImage", "note", "created_at", "updated_at",
]);
// Existing readers/photo operations retain A:P; business mirror writes extend to A:U.
const PARCEL_MIRROR_HEADERS = Object.freeze([...PARCEL_HEADERS, "water_sources", "water_source_other", "recorder_role", "landowner_first_name", "landowner_last_name"]);
const DELETED_PARCEL_HEADERS = Object.freeze([...PARCEL_MIRROR_HEADERS, "deleted_at"]);
const DELETED_PHOTO_HEADERS = Object.freeze(["parcel_code", "Image", "LinkImage", "deleted_at"]);

function imageConflict() {
  const error = createHttpError(409, "ข้อมูลรูปภาพแปลงขัดแย้งกัน");
  error.code = "PARCEL_IMAGE_CONFLICT";
  return error;
}

function iso(value) {
  if (!value) return "";
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(value)).map(({ type, value: part }) => [type, part]));
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

function userCells(user) {
  return [user.id, user.display_name || "", iso(user.created_at), iso(user.updated_at), user.first_name || "", user.last_name || ""];
}

function formatCoordinate(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return "";
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

function parcelCells(parcel, images = []) {
  return [
    parcel.owner_user_id, parcel.display_name || "", parcel.parcel_code, parcel.parcel_name || "",
    parcel.crop_type, parcel.rice_variety || "", parcel.planting_date || "",
    formatCoordinate(parcel.representative_lat, parcel.representative_lng),
    JSON.stringify(parcel.geometry), Number(parcel.area_sqm), Number(parcel.area_rai),
    JSON.stringify(images.map((image) => image.fileName)),
    JSON.stringify(images.map((image) => image.linkImage)),
    parcel.note || "",
    iso(parcel.created_at), iso(parcel.updated_at),
  ];
}

function parcelMirrorCells(parcel, images = []) {
  return [...parcelCells(parcel, images), JSON.stringify(parcel.water_sources || []), parcel.water_source_other || "",
    parcel.recorder_role || "", parcel.landowner_first_name || "", parcel.landowner_last_name || ""];
}

function imageFileId(link) {
  let url;
  try { url = new URL(link); } catch { throw new Error("Invalid parcel image link"); }
  const id = url.searchParams.get("id");
  const oldFormat = url.hostname === "drive.google.com" && url.pathname === "/uc";
  const newFormat = url.hostname === "drive.usercontent.google.com" && url.pathname === "/download";
  if (url.protocol !== "https:" || url.port || url.username || url.password || url.hash ||
    (!oldFormat && !newFormat) || [...url.searchParams].length !== 2 ||
    url.searchParams.getAll("id").length !== 1 ||
    url.searchParams.getAll("export").length !== 1 ||
    url.searchParams.get("export") !== "view" ||
    !id || !/^[a-zA-Z0-9_-]+$/.test(id)) {
    throw new Error("Invalid parcel image link");
  }
  return id;
}

function parseParcelImages(cells) {
  let names;
  let links;
  try {
    names = JSON.parse(cells[11] || "[]");
    links = JSON.parse(cells[12] || "[]");
  } catch { throw new Error("Invalid parcel image arrays"); }
  if (!Array.isArray(names) || !Array.isArray(links) || names.length !== links.length ||
    names.some((name) => typeof name !== "string" || !/^[a-zA-Z0-9_-]+\.webp$/.test(name)) ||
    links.some((link) => typeof link !== "string")) {
    throw new Error("Invalid parcel image arrays");
  }
  if (new Set(names).size !== names.length) throw imageConflict();
  return names.map((fileName, index) => ({
    id: fileName, fileName, fileId: imageFileId(links[index]),
  })).map((image) => ({ ...image, linkImage: imageLink(image.fileId) }));
}

function imageLink(fileId) {
  if (typeof fileId !== "string" || !/^[a-zA-Z0-9_-]+$/.test(fileId)) {
    throw new Error("Invalid parcel image file id");
  }
  const url = new URL("https://drive.usercontent.google.com/download");
  url.searchParams.set("id", fileId);
  url.searchParams.set("export", "view");
  return url.toString();
}

function createGoogleParcelIntegration(env = process.env, google = require("googleapis").google,
  bridgeOptions = {}) {
  if (env.GOOGLE_MIRROR_ENABLED !== "true") {
    return { enabled: false };
  }
  const accountJson = env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const spreadsheetId = env.GOOGLE_SHEETS_SPREADSHEET_ID;
  if (!accountJson || !spreadsheetId) {
    throw new Error("Google Sheets integration is enabled but configuration is incomplete");
  }
  let credentials;
  try {
    credentials = JSON.parse(accountJson);
  } catch (error) {
    throw new Error("Google service account configuration is invalid");
  }
  const sheetsAuth = new google.auth.GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  const sheets = google.sheets({ version: "v4", auth: sheetsAuth });
  const provider = env.GOOGLE_DRIVE_PROVIDER;
  const readProvider = String(env.GOOGLE_DRIVE_READ_PROVIDER || "").trim() || "apps-script";
  const folderId = env.GOOGLE_DRIVE_PARCEL_IMAGE_FOLDER_ID;
  let drive;
  let oauthDrive;
  const oauthDiagnostics = new (require("node:async_hooks").AsyncLocalStorage)();
  function instrumentOAuth(auth) {
    if (typeof auth.getRequestMetadataAsync !== "function") return;
    const getRequestMetadata = auth.getRequestMetadataAsync.bind(auth);
    auth.getRequestMetadataAsync = async (...args) => {
      const diagnostic = oauthDiagnostics.getStore();
      diagnostic?.mark("OAUTH_TOKEN_REQUEST_STARTED");
      try {
        const metadata = await getRequestMetadata(...args);
        diagnostic?.mark("OAUTH_TOKEN_READY");
        diagnostic?.mark("DRIVE_READ_STARTED");
        return metadata;
      } catch (error) {
        diagnostic?.providerError(error);
        throw error;
      }
    };
  }
  if (provider === "apps-script") {
    try {
      drive = createAppsScriptDriveBridge({
        url: env.GOOGLE_DRIVE_APPS_SCRIPT_URL,
        secret: env.GOOGLE_DRIVE_APPS_SCRIPT_SECRET,
        ...bridgeOptions,
      });
    } catch { /* Sheet mirroring remains available when Drive is misconfigured. */ }
  } else if (provider === "oauth") {
    const clientId = env.GOOGLE_DRIVE_OAUTH_CLIENT_ID;
    const clientSecret = env.GOOGLE_DRIVE_OAUTH_CLIENT_SECRET;
    const refreshToken = env.GOOGLE_DRIVE_OAUTH_REFRESH_TOKEN;
    if (folderId && clientId && clientSecret && refreshToken) {
      const driveAuth = new google.auth.OAuth2(clientId, clientSecret);
      driveAuth.setCredentials({ refresh_token: refreshToken });
      instrumentOAuth(driveAuth);
      oauthDrive = google.drive({ version: "v3", auth: driveAuth });
      drive = {
        async uploadImage(bytes, fileName) {
          const response = await atGoogleStage("drive-upload", () => oauthDrive.files.create({
            requestBody: { name: fileName, parents: [folderId] },
            media: { mimeType: "image/webp", body: Readable.from(bytes) }, fields: "id",
          }));
          if (typeof response.data.id !== "string" || !response.data.id) {
            throw tagGoogleError(new Error("Google Drive did not return a file id"), "drive-upload");
          }
          return response.data.id;
        },
        async deleteImage(fileId) {
          await atGoogleStage("drive-delete", () => oauthDrive.files.delete({ fileId }));
        },
        async getImage(fileId) {
          const response = await atGoogleStage("drive-read", () =>
            oauthDrive.files.get({ fileId, alt: "media" }, { responseType: "stream" }));
          return response.data;
        },
      };
    }
  }
  let readDrive;
  if (readProvider === "apps-script") {
    if (provider === "apps-script") {
      readDrive = drive;
    } else {
      try {
        readDrive = createAppsScriptDriveBridge({
          url: env.GOOGLE_DRIVE_APPS_SCRIPT_URL,
          secret: env.GOOGLE_DRIVE_APPS_SCRIPT_SECRET,
          ...bridgeOptions,
        });
      } catch { /* A missing bridge is reported by getImage without changing writes. */ }
    }
  } else if (readProvider === "service-account") {
    readDrive = createServiceAccountDriveRead({ google, credentials, folderId });
  } else if (readProvider === "oauth") {
    const clientId = env.GOOGLE_DRIVE_OAUTH_CLIENT_ID;
    const clientSecret = env.GOOGLE_DRIVE_OAUTH_CLIENT_SECRET;
    const refreshToken = env.GOOGLE_DRIVE_OAUTH_REFRESH_TOKEN;
    if (clientId && clientSecret && refreshToken) {
      if (!oauthDrive) {
        const auth = new google.auth.OAuth2(clientId, clientSecret);
        auth.setCredentials({ refresh_token: refreshToken });
        instrumentOAuth(auth);
        oauthDrive = google.drive({ version: "v3", auth });
      }
      readDrive = { async getImage(fileId, diagnostic) {
        try {
          const fetchImage = () => oauthDrive.files.get(
            { fileId, alt: "media" }, { responseType: "stream" });
          const response = await (diagnostic ? oauthDiagnostics.run(diagnostic, fetchImage) : fetchImage());
          if (!response?.data || typeof response.data.pipe !== "function") {
            throw new Error("Invalid Drive stream");
          }
          diagnostic?.mark("DRIVE_READ_HEADERS_RECEIVED");
          return response.data;
        } catch (error) {
          diagnostic?.providerError(error);
          throw tagGoogleError(createHttpError(503, "บริการอ่านรูปภาพแปลงขัดข้อง"), "drive-read");
        }
      } };
    }
  }
  function requireDrive() {
    if (!drive) {
      throw tagGoogleError(createHttpError(503, "บริการรูปภาพแปลงยังไม่พร้อมใช้งาน"), "drive-config");
    }
    return drive;
  }
  function requireReadDrive() {
    if (!readDrive) {
      const message = ["apps-script", "oauth", "service-account"].includes(readProvider)
        ? "บริการอ่านรูปภาพแปลงยังไม่พร้อมใช้งาน"
        : "Invalid Google Drive read provider configuration";
      throw tagGoogleError(createHttpError(503, message), "drive-config");
    }
    return readDrive;
  }
  let sheetWrites = Promise.resolve();

  async function assertParcelHeaders(includeWater = false) {
    const expectedHeaders = includeWater ? PARCEL_MIRROR_HEADERS : PARCEL_HEADERS;
    let response;
    try {
      response = await atGoogleStage("sheets-header-check", () =>
        sheets.spreadsheets.values.get({ spreadsheetId, range: includeWater ? "parcels!A1:U1" : "parcels!A1:P1" }));
    } catch (error) {
      error.isSheetReadFailure = true;
      throw error;
    }
    const headers = response.data.values?.[0] || [];
    if (headers.length !== expectedHeaders.length ||
      headers.some((header, index) => header !== expectedHeaders[index])) {
      const error = new Error(`Google parcels sheet headers do not match the expected A-${includeWater ? "U" : "P"} contract`);
      error.code = "SHEET_HEADER_MISMATCH";
      throw tagGoogleError(error, "sheets-header-check");
    }
  }

  async function assertUserHeaders() {
    const response = await atGoogleStage("sheets-header-check", () => sheets.spreadsheets.values.get({ spreadsheetId, range: "users!A1:F1" }));
    const headers = response.data.values?.[0] || [];
    if (headers.length !== USER_HEADERS.length || headers.some((header, index) => header !== USER_HEADERS[index])) {
      const error = new Error("Google users sheet headers do not match the expected A-F contract");
      error.code = "SHEET_HEADER_MISMATCH";
      throw tagGoogleError(error, "sheets-header-check");
    }
  }

  async function assertArchiveHeaders(tab, range, expected) {
    let response;
    try {
      response = await atGoogleStage("sheets-header-check", () =>
        sheets.spreadsheets.values.get({ spreadsheetId, range }));
    } catch (error) {
      const status = Number(error?.response?.status ?? error?.statusCode);
      if (status === 400 || status === 404) {
        const mismatch = new Error(`Google ${tab} sheet is missing or has an invalid header`);
        mismatch.code = "SHEET_HEADER_MISMATCH";
        throw tagGoogleError(mismatch, "sheets-header-check");
      }
      throw error;
    }
    const headers = response.data.values?.[0] || [];
    if (headers.length !== expected.length || headers.some((header, index) => header !== expected[index])) {
      const error = new Error(`Google ${tab} sheet headers do not match the expected contract`);
      error.code = "SHEET_HEADER_MISMATCH";
      throw tagGoogleError(error, "sheets-header-check");
    }
  }

  async function archiveRows(range, stage) {
    const response = await atGoogleStage(stage, () => sheets.spreadsheets.values.get({ spreadsheetId, range }));
    return response.data.values || [];
  }

  async function deleteSheetRow(tab, rowNumber, stage) {
    const metadata = await atGoogleStage(stage, () => sheets.spreadsheets.get({
      spreadsheetId, fields: "sheets(properties(sheetId,title))",
    }));
    const sheet = metadata.data.sheets.find((item) => item.properties.title === tab);
    if (!sheet) {
      const error = new Error(`Google ${tab} sheet is missing`);
      error.code = "SHEET_HEADER_MISMATCH";
      throw tagGoogleError(error, "sheets-header-check");
    }
    await atGoogleStage(stage, () => sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests: [{ deleteDimension: { range: {
        sheetId: sheet.properties.sheetId, dimension: "ROWS",
        startIndex: rowNumber - 1, endIndex: rowNumber,
      } } }] },
    }));
  }

  async function findRow(tab, key) {
    let response;
    try {
      response = await atGoogleStage("sheets-read", () => sheets.spreadsheets.values.get({
        spreadsheetId, range: tab === SPREADSHEET_TABS.users ? "users!A2:F" : "parcels!A2:P",
      }));
    } catch (error) {
      error.isSheetReadFailure = true;
      throw error;
    }
    const rows = response.data.values || [];
    const column = tab === SPREADSHEET_TABS.users ? 0 : 2;
    const index = rows.findIndex((row) => row[column] === key);
    return index < 0 ? null : { number: index + 2, cells: rows[index] };
  }

  function serializeWrite(action) {
    const operation = sheetWrites.then(action);
    sheetWrites = operation.catch(() => {});
    return operation;
  }

  async function upsert(tab, key, cells) {
    return atGoogleStage(tab === SPREADSHEET_TABS.users ? "sheets-upsert-user" : "sheets-upsert-parcel", () => serializeWrite(async () => {
      if (tab === SPREADSHEET_TABS.parcels) await assertParcelHeaders();
      else await assertUserHeaders();
      const row = await findRow(tab, key);
      if (row) {
        await sheets.spreadsheets.values.update({
          spreadsheetId, range: tab === SPREADSHEET_TABS.users
            ? `users!A${row.number}:F${row.number}` : `parcels!A${row.number}:P${row.number}`,
          valueInputOption: "RAW", requestBody: { values: [cells] },
        });
      } else {
        await sheets.spreadsheets.values.append({
          spreadsheetId, range: tab === SPREADSHEET_TABS.users ? "users!A:F" : "parcels!A:P",
          valueInputOption: "RAW",
          insertDataOption: "INSERT_ROWS", requestBody: { values: [cells] },
        });
      }
    }));
  }

  return {
    enabled: true,
    readProvider,
    async readDashboardRows() {
      const response = await atGoogleStage("sheets-read", () => sheets.spreadsheets.values.get({
        spreadsheetId, range: "parcels!A1:U",
      }));
      const [headers = [], ...rows] = response.data.values || [];
      if (![16, 18, 21].includes(headers.length) ||
        headers.some((header, index) => header !== PARCEL_MIRROR_HEADERS[index])) {
        throw tagGoogleError(new Error("Google parcels sheet headers do not match the expected A-P contract"),
          "sheets-header-check");
      }
      return rows;
    },
    async uploadImage(bytes, fileName, options) { return requireDrive().uploadImage(bytes, fileName, options); },
    async deleteImage(fileId) { return requireDrive().deleteImage(fileId); },
    async getImage(fileId, diagnostic) { return requireReadDrive().getImage(fileId, diagnostic); },
    upsertUser(user) { return upsert(SPREADSHEET_TABS.users, user.id, userCells(user)); },
    upsertParcel(parcel) {
      return atGoogleStage("sheets-upsert-parcel", () => serializeWrite(async () => {
        await assertParcelHeaders(true);
        const row = await findRow(SPREADSHEET_TABS.parcels, parcel.parcel_code);
        if (row && row.cells[0] !== parcel.owner_user_id) throw new Error("Parcel Sheet owner mismatch");
        const cells = parcelMirrorCells(parcel, row ? parseParcelImages(row.cells) : []);
        if (row) {
          await sheets.spreadsheets.values.update({ spreadsheetId,
            range: `parcels!A${row.number}:U${row.number}`, valueInputOption: "RAW",
            requestBody: { values: [cells] } });
        } else {
          await sheets.spreadsheets.values.append({ spreadsheetId, range: "parcels!A:U",
            valueInputOption: "RAW", insertDataOption: "INSERT_ROWS", requestBody: { values: [cells] } });
        }
      }));
    },
    getParcelImages(parcelCode, ownerUserId) {
      return atGoogleStage("sheets-read", () => serializeWrite(async () => {
        await assertParcelHeaders();
        const row = await findRow(SPREADSHEET_TABS.parcels, parcelCode);
        if (!row) throw Object.assign(new Error("Parcel Sheet row is missing"), { code: "PARCEL_SHEET_ROW_MISSING" });
        if (row.cells[0] !== ownerUserId) throw new Error("Parcel Sheet owner mismatch");
        return parseParcelImages(row.cells);
      }));
    },
    findParcelImage(parcelCode, ownerUserId, fileName) {
      return atGoogleStage("sheets-read", () => serializeWrite(async () => {
        await assertParcelHeaders();
        const row = await findRow(SPREADSHEET_TABS.parcels, parcelCode);
        if (!row) return null;
        if (row.cells[0] !== ownerUserId) throw createHttpError(404, "Parcel not found");
        return parseParcelImages(row.cells).find((image) => image.fileName === fileName) || null;
      }));
    },
    getParcelImageCount(parcelCode, ownerUserId) {
      return atGoogleStage("sheets-read", () => serializeWrite(async () => {
        await assertParcelHeaders();
        const row = await findRow(SPREADSHEET_TABS.parcels, parcelCode);
        if (!row) return 0;
        if (row.cells[0] !== ownerUserId) throw createHttpError(404, "Parcel not found");
        return parseParcelImages(row.cells).length;
      }));
    },
    getParcelImageCounts(parcels) {
      return atGoogleStage("sheets-read", () => serializeWrite(async () => {
        if (!Array.isArray(parcels)) throw new Error("Invalid parcel image count request");
        const ranges = ["parcels!A1:P1", "parcels!A2:A", "parcels!C2:C", "parcels!L2:M"];
        let response;
        try {
          response = await sheets.spreadsheets.values.batchGet({ spreadsheetId, ranges });
        } catch (error) {
          error.isSheetReadFailure = true;
          throw error;
        }
        const valueRanges = response.data.valueRanges;
        if (!Array.isArray(valueRanges) || valueRanges.length !== ranges.length) {
          throw new Error("Google Sheets returned an invalid parcel image count response");
        }
        const [headerRange, ownerRange, codeRange, imageRange] = valueRanges;
        const headers = headerRange.values?.[0] || [];
        if (headers.length !== PARCEL_HEADERS.length ||
          headers.some((header, index) => header !== PARCEL_HEADERS[index])) {
          const error = new Error("Google parcels sheet headers do not match the expected A-P contract");
          error.code = "SHEET_HEADER_MISMATCH";
          throw tagGoogleError(error, "sheets-header-check");
        }
        const requestedOwners = new Map(parcels.map(({ parcelCode, ownerUserId }) => [parcelCode, ownerUserId]));
        const owners = ownerRange.values || [];
        const codes = codeRange.values || [];
        const imageRows = imageRange.values || [];
        const counts = new Map();
        for (let index = 0; index < codes.length; index += 1) {
          const code = codes[index]?.[0];
          if (!requestedOwners.has(code) || counts.has(code)) continue;
          if (owners[index]?.[0] !== requestedOwners.get(code)) throw createHttpError(404, "Parcel not found");
          const row = new Array(13).fill("");
          row[11] = imageRows[index]?.[0] ?? "";
          row[12] = imageRows[index]?.[1] ?? "";
          counts.set(code, parseParcelImages(row).length);
        }
        for (const { parcelCode } of parcels) {
          if (!counts.has(parcelCode)) counts.set(parcelCode, 0);
        }
        return counts;
      }));
    },
    appendParcelImage(parcelCode, ownerUserId, fileName, fileId, parcelRecord) {
      return atGoogleStage("sheets-append-image", () => serializeWrite(async () => {
        await assertParcelHeaders();
        const row = await findRow(SPREADSHEET_TABS.parcels, parcelCode);
        if (row && row.cells[0] !== ownerUserId) throw new Error("Parcel Sheet owner mismatch");
        if (!row && (!parcelRecord || parcelRecord.owner_user_id !== ownerUserId ||
          parcelRecord.parcel_code !== parcelCode)) throw new Error("Parcel Sheet row is missing");
        const images = row ? parseParcelImages(row.cells) : [];
        const existing = images.find((item) => item.fileName === fileName);
        if (existing) {
          if (existing.fileId !== fileId) throw imageConflict();
          return existing;
        }
        if (images.length >= 5) throw createHttpError(400, "เลือกได้สูงสุด 5 รูป");
        const image = { id: fileName, fileName, linkImage: imageLink(fileId), fileId };
        images.push(image);
        if (row) {
          await sheets.spreadsheets.values.update({ spreadsheetId,
            range: `parcels!L${row.number}:M${row.number}`, valueInputOption: "RAW",
            requestBody: { values: [[JSON.stringify(images.map((item) => item.fileName)),
              JSON.stringify(images.map((item) => item.linkImage))]] } });
        } else {
          await assertParcelHeaders(true);
          await sheets.spreadsheets.values.append({ spreadsheetId, range: "parcels!A:U",
            valueInputOption: "RAW", insertDataOption: "INSERT_ROWS",
            requestBody: { values: [parcelMirrorCells(parcelRecord, images)] } });
        }
        return image;
      }));
    },
    replaceParcelImages(parcelCode, ownerUserId, expected, finalImages) {
      return atGoogleStage("sheets-replace-images", () => serializeWrite(async () => {
        await assertParcelHeaders();
        const row = await findRow(SPREADSHEET_TABS.parcels, parcelCode);
        if (!row || row.cells[0] !== ownerUserId) throw createHttpError(404, "Parcel not found");
        const current = parseParcelImages(row.cells);
        const same = (left, right) => left.length === right.length && left.every((image, index) =>
          image.fileName === right[index]?.fileName && image.fileId === right[index]?.fileId);
        if (same(current, finalImages)) return current;
        if (!same(current, expected)) throw imageConflict();
        if (finalImages.length > 5 || new Set(finalImages.map((image) => image.fileName)).size !== finalImages.length ||
          finalImages.some((image) => typeof image.fileName !== "string" ||
            !/^[A-Za-z0-9_-]+\.webp$/.test(image.fileName))) throw imageConflict();
        const links = finalImages.map((image) => imageLink(image.fileId));
        await sheets.spreadsheets.values.update({ spreadsheetId,
          range: `parcels!L${row.number}:M${row.number}`, valueInputOption: "RAW",
          requestBody: { values: [[JSON.stringify(finalImages.map((image) => image.fileName)),
            JSON.stringify(links)]] } });
        return finalImages;
      }));
    },
    deleteParcel(parcelCode) {
      return atGoogleStage("sheets-delete-parcel", () => serializeWrite(async () => {
        await assertParcelHeaders();
        const row = await findRow(SPREADSHEET_TABS.parcels, parcelCode);
        if (!row) return;
        const metadata = await sheets.spreadsheets.get({ spreadsheetId, fields: "sheets(properties(sheetId,title))" });
        const sheet = metadata.data.sheets.find((item) => item.properties.title === SPREADSHEET_TABS.parcels);
        if (!sheet) throw new Error("parcels sheet is missing");
        await sheets.spreadsheets.batchUpdate({
          spreadsheetId,
          requestBody: { requests: [{ deleteDimension: {
            range: { sheetId: sheet.properties.sheetId, dimension: "ROWS", startIndex: row.number - 1, endIndex: row.number },
          } }] },
        });
      }));
    },
    archiveParcelRow(parcelCode, deletedAtIso) {
      return atGoogleStage("sheets-archive-parcel", () => serializeWrite(async () => {
        await assertParcelHeaders(true);
        await assertArchiveHeaders("deleted_parcels", "deleted_parcels!A1:V1", DELETED_PARCEL_HEADERS);
        const sourceRows = await archiveRows("parcels!A2:U", "sheets-read");
        const archivedRows = await archiveRows("deleted_parcels!A2:V", "sheets-read");
        const sourceIndex = sourceRows.findIndex((row) => row[2] === parcelCode);
        const archiveIndex = archivedRows.findIndex((row) => row[2] === parcelCode);
        if (sourceIndex < 0) return;
        if (archiveIndex < 0) {
          const source = Array.from({ length: PARCEL_MIRROR_HEADERS.length }, (_, index) => sourceRows[sourceIndex][index] ?? "");
          await sheets.spreadsheets.values.append({ spreadsheetId, range: "deleted_parcels!A:V",
            valueInputOption: "RAW", insertDataOption: "INSERT_ROWS",
            requestBody: { values: [[...source, iso(deletedAtIso)]] } });
        }
        await deleteSheetRow("parcels", sourceIndex + 2, "sheets-archive-parcel");
      }));
    },
    purgeArchivedParcelRow(parcelCode) {
      return atGoogleStage("sheets-purge-archived-parcel", () => serializeWrite(async () => {
        await assertArchiveHeaders("deleted_parcels", "deleted_parcels!A1:V1", DELETED_PARCEL_HEADERS);
        const rows = await archiveRows("deleted_parcels!A2:V", "sheets-read");
        const index = rows.findIndex((row) => row[2] === parcelCode);
        if (index >= 0) await deleteSheetRow("deleted_parcels", index + 2, "sheets-purge-archived-parcel");
      }));
    },
    restoreArchivedParcelRow(parcelCode) {
      return atGoogleStage("sheets-restore-archived-parcel", () => serializeWrite(async () => {
        await assertParcelHeaders(true);
        await assertArchiveHeaders("deleted_parcels", "deleted_parcels!A1:V1", DELETED_PARCEL_HEADERS);
        const sourceRows = await archiveRows("parcels!A2:U", "sheets-read");
        const archivedRows = await archiveRows("deleted_parcels!A2:V", "sheets-read");
        const sourceIndexes = sourceRows.map((row, index) => row[2] === parcelCode ? index : -1).filter((index) => index >= 0);
        const archivedIndexes = archivedRows.map((row, index) => row[2] === parcelCode ? index : -1).filter((index) => index >= 0);
        if (sourceIndexes.length > 1 || archivedIndexes.length > 1) throw new Error("Duplicate parcel rows in archive");
        if (!archivedIndexes.length) return { restored: sourceIndexes.length === 1 };
        if (!sourceIndexes.length) {
          const archived = archivedRows[archivedIndexes[0]];
          const source = Array.from({ length: PARCEL_MIRROR_HEADERS.length }, (_, index) => archived[index] ?? "");
          await sheets.spreadsheets.values.append({ spreadsheetId, range: "parcels!A:U",
            valueInputOption: "RAW", insertDataOption: "INSERT_ROWS", requestBody: { values: [source] } });
        }
        await deleteSheetRow("deleted_parcels", archivedIndexes[0] + 2, "sheets-restore-archived-parcel");
        return { restored: true };
      }));
    },
    appendDeletedPhotos(parcelCode, images, deletedAtIso) {
      return atGoogleStage("sheets-append-deleted-photos", () => serializeWrite(async () => {
        await assertArchiveHeaders("deleted_photos", "deleted_photos!A1:D1", DELETED_PHOTO_HEADERS);
        if (!Array.isArray(images) || images.length > 5) throw new Error("Invalid deleted photo rows");
        const existing = await archiveRows("deleted_photos!A2:D", "sheets-read");
        const links = new Set(existing.filter((row) => row[0] === parcelCode).map((row) => row[2]));
        const timestamp = iso(deletedAtIso);
        const rows = [];
        for (const image of images) {
          if (typeof image?.fileName !== "string" || !/^[A-Za-z0-9_-]+\.webp$/.test(image.fileName)) {
            throw new Error("Invalid deleted photo filename");
          }
          const link = imageLink(image.fileId);
          if (links.has(link)) continue;
          links.add(link);
          rows.push([parcelCode, image.fileName, link, timestamp]);
        }
        if (rows.length) await sheets.spreadsheets.values.append({ spreadsheetId,
          range: "deleted_photos!A:D", valueInputOption: "RAW", insertDataOption: "INSERT_ROWS",
          requestBody: { values: rows } });
      }));
    },
    purgeDeletedPhotoRows(parcelCode, fileIds) {
      return atGoogleStage("sheets-purge-deleted-photos", () => serializeWrite(async () => {
        await assertArchiveHeaders("deleted_photos", "deleted_photos!A1:D1", DELETED_PHOTO_HEADERS);
        if (!Array.isArray(fileIds) || fileIds.length > 100) throw new Error("Invalid deleted photo references");
        const links = new Set(fileIds.map((fileId) => imageLink(fileId)));
        if (!links.size) return;
        const rows = await archiveRows("deleted_photos!A2:D", "sheets-read");
        const numbers = rows.map((row, index) => row[0] === parcelCode && links.has(row[2]) ? index + 2 : null)
          .filter((number) => number !== null).sort((left, right) => right - left);
        for (const number of numbers) await deleteSheetRow("deleted_photos", number, "sheets-purge-deleted-photos");
      }));
    },
    listDeletedPhotos() {
      return atGoogleStage("sheets-list-deleted-photos", () => serializeWrite(async () => {
        await assertArchiveHeaders("deleted_photos", "deleted_photos!A1:D1", DELETED_PHOTO_HEADERS);
        const rows = await archiveRows("deleted_photos!A2:D", "sheets-read");
        return rows.map((row) => {
          const parcelCode = String(row[0] || "");
          const fileName = String(row[1] || "");
          const linkImage = String(row[2] || "");
          if (!/^[A-Za-z0-9_-]{1,30}$/.test(parcelCode) || !/^[A-Za-z0-9_-]+\.webp$/.test(fileName)) {
            throw new Error("Invalid deleted photo row");
          }
          const fileId = imageFileId(linkImage);
          return { parcelCode, fileName, linkImage, fileId, deletedAt: row[3] || "" };
        });
      }));
    },
    restoreDeletedPhoto(parcelCode, ownerUserId, linkImage) {
      return atGoogleStage("sheets-restore-deleted-photo", () => serializeWrite(async () => {
        await assertParcelHeaders();
        await assertArchiveHeaders("deleted_photos", "deleted_photos!A1:D1", DELETED_PHOTO_HEADERS);
        if (!/^[A-Za-z0-9_-]{1,30}$/.test(parcelCode || "") ||
          !/^[0-9a-f-]{36}$/i.test(ownerUserId || "")) throw new Error("Invalid deleted photo owner");
        const archivedRows = await archiveRows("deleted_photos!A2:D", "sheets-read");
        const matches = archivedRows.map((row, index) => row[0] === parcelCode && row[2] === linkImage ? index : -1)
          .filter((index) => index >= 0);
        if (matches.length > 1) throw new Error("Duplicate deleted photo rows");
        const row = await findRow(SPREADSHEET_TABS.parcels, parcelCode);
        if (!row) throw createHttpError(404, "ไม่พบแปลง");
        if (row.cells[0] !== ownerUserId) throw createHttpError(404, "ไม่พบแปลง");
        const images = parseParcelImages(row.cells);
        if (!matches.length) {
          if (images.some((image) => image.linkImage === linkImage)) return { restored: true, alreadyRestored: true };
          throw createHttpError(404, "ไม่พบรูปที่ถูกลบ");
        }
        const archived = archivedRows[matches[0]];
        const fileName = archived[1];
        const fileId = imageFileId(linkImage);
        if (!/^[A-Za-z0-9_-]+\.webp$/.test(fileName || "")) throw new Error("Invalid deleted photo filename");
        const alreadyPresent = images.some((image) => image.fileName === fileName || image.fileId === fileId);
        if (!alreadyPresent) {
          if (images.length >= 5) throw createHttpError(409, "แปลงนี้มีรูปครบ 5 รูปแล้ว");
          images.push({ id: fileName, fileName, fileId, linkImage: imageLink(fileId) });
          await sheets.spreadsheets.values.update({ spreadsheetId,
            range: `parcels!L${row.number}:M${row.number}`, valueInputOption: "RAW",
            requestBody: { values: [[JSON.stringify(images.map((image) => image.fileName)),
              JSON.stringify(images.map((image) => image.linkImage))]] } });
        }
        await deleteSheetRow("deleted_photos", matches[0] + 2, "sheets-restore-deleted-photo");
        return { restored: true, alreadyRestored: alreadyPresent };
      }));
    },
  };
}

module.exports = { createGoogleParcelIntegration, userCells, parcelCells, formatCoordinate,
  parcelMirrorCells, USER_HEADERS, parseParcelImages, imageLink, PARCEL_HEADERS, PARCEL_MIRROR_HEADERS,
  DELETED_PARCEL_HEADERS, DELETED_PHOTO_HEADERS, imageFileId };
