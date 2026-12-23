// Photos of the "ถาม" tab in Google Drive, through the same bridge and folder as parcel photos.
// They are kept after the answer is stored, so a slow or broken Drive never delays an answer.
const sharp = require("sharp");
const { askError } = require("./askStore");

const MAX_WAITING = 20;
const CYCLE_MS = 10 * 60_000;
const BATCH = 5;
const MAX_PER_CYCLE = 50;
const labelOf = (error) => error?.bridgeCategory || error?.code || "unknown";

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

function createAskPhotos({ store, google, logger = console, pause = wait }) {
  let waiting = 0;
  let queue = Promise.resolve();

  // The file is in Drive now, so losing its id would leave it there for good.
  async function remember(id, fileId) {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await store.savePhoto(id, fileId);
      } catch (error) {
        logger.error("ask-photo-save-failed", { photoId: id, attempt, reason: labelOf(error) });
        if (attempt === 4) return false;
        await pause(1000 * attempt);
      }
    }
  }

  async function keep(messageId, image, position) {
    const id = await store.reservePhoto(messageId, position);
    if (!id) return;
    let fileId;
    try {
      const bytes = await sharp(Buffer.from(image.slice(image.indexOf(",") + 1), "base64")).webp({ quality: 75 }).toBuffer();
      // Sent once only: after a timeout Drive may already have the file, and a second try would make a copy.
      fileId = await google.uploadImage(bytes, `ask_${id}.webp`);
    } catch (error) {
      logger.error("ask-photo-save-failed", { photoId: id, reason: labelOf(error) });
      await store.removePhoto(id);
      return;
    }
    if (!await remember(id, fileId)) await google.deleteImage(fileId);
  }

  function save(messageId, images) {
    if (!google?.enabled || waiting >= MAX_WAITING) return;
    waiting += 1;
    queue = queue.then(async () => {
      for (const [position, image] of images.entries()) {
        await keep(messageId, image, position).catch((error) => logger.error("ask-photo-save-failed", { messageId, reason: labelOf(error) }));
      }
      waiting -= 1;
    });
  }

  async function read(userId, id) {
    const fileId = await store.findPhotoFile(userId, id);
    if (!fileId || !google?.enabled) throw askError(404, "ASK_PHOTO_GONE", "ไม่พบรูปนี้แล้ว");
    const chunks = [];
    for await (const chunk of await google.getImage(fileId)) chunks.push(chunk);
    return Buffer.concat(chunks);
  }

  return { save, read, waiting: () => waiting, whenIdle: () => queue };
}

// Deletes messages after 90 days and the Drive files of photos nobody can open any more.
function createAskPhotoCleaner({ store, google, logger = console }) {
  let timer = null;
  let busy = false;

  async function runCycle() {
    if (busy) return;
    busy = true;
    try {
      await store.purgeExpired();
      for (let done = 0; google?.enabled && done < MAX_PER_CYCLE;) {
        const photos = await store.claimDeadPhotos(BATCH);
        if (!photos.length) break;
        done += photos.length;
        for (const { id, fileId } of photos) {
          try {
            if (fileId) await google.deleteImage(fileId);
            await store.removePhoto(id);
          } catch (error) {
            logger.error("ask-photo-delete-failed", { photoId: id, reason: labelOf(error) });
          }
        }
      }
    } catch (error) {
      // 42P01: this server runs before the ask tables are created.
      if (error?.code !== "42P01") logger.error("ask-cleanup-failed", { reason: labelOf(error) });
    } finally {
      busy = false;
    }
  }

  function start() {
    if (timer) return;
    timer = setInterval(() => { void runCycle(); }, CYCLE_MS);
    timer.unref();
    void runCycle();
  }

  function stop() {
    clearInterval(timer);
    timer = null;
  }

  return { runCycle, start, stop };
}

module.exports = { createAskPhotos, createAskPhotoCleaner };
