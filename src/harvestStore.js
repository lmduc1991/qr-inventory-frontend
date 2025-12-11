// src/harvestStore.js
// Harvest photo store that prefers Capacitor Filesystem, with browser fallback.
//
// Stored metadata in localStorage:
//
// {
//   [itemId]: {
//      itemId: "GA10005C",
//      photos: [
//        {
//          id,
//          fileName,   // e.g. "GA10005C.jpg", "GA10005C (2).jpg"
//          path,       // filesystem path (if saved via Capacitor) or null
//          storage,    // "filesystem" | "dataUrl"
//          dataUrl?,   // only present if storage === "dataUrl"
//          takenAt
//        }
//      ]
//   },
//   ...
// }

import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory } from "@capacitor/filesystem";
import { Device } from "@capacitor/device";

const STORAGE_KEY = "qr_inventory_harvests_v2"; // new version

const HAS_FILESYSTEM =
  typeof Capacitor !== "undefined" &&
  typeof Capacitor.isNativePlatform === "function" &&
  Capacitor.isNativePlatform();

// ~300 MB threshold for "low storage" warning (you can adjust this)
const LOW_STORAGE_BYTES = 300 * 1024 * 1024;

// avoid spamming alerts: only warn every 5 minutes max
let lastLowStorageWarningAt = 0;
const LOW_STORAGE_WARNING_INTERVAL_MS = 5 * 60 * 1000;

// --- helpers to load/save metadata in localStorage ---

function loadAll() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch (e) {
    console.error("Failed to load harvest store", e);
    return {};
  }
}

function saveAll(obj) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
  } catch (e) {
    console.error("Failed to save harvest store", e);
  }
}

// Build next filename for a given baseId:
// GA10005C.jpg, GA10005C (2).jpg, GA10005C (3).jpg, ...
function buildNextFileName(baseId, existingNames) {
  const first = `${baseId}.jpg`;
  if (!existingNames.has(first)) {
    existingNames.add(first);
    return first;
  }

  let counter = 2;
  while (true) {
    const candidate = `${baseId} (${counter}).jpg`;
    if (!existingNames.has(candidate)) {
      existingNames.add(candidate);
      return candidate;
    }
    counter += 1;
  }
}

// --- low-storage warning helper ---

async function checkLowStorageOnce() {
  if (!HAS_FILESYSTEM) return;

  const now = Date.now();
  if (now - lastLowStorageWarningAt < LOW_STORAGE_WARNING_INTERVAL_MS) return;

  try {
    const info = await Device.getInfo();
    // realDiskFree is in bytes on Capacitor 4/5
    const freeBytes = info.realDiskFree;

    if (typeof freeBytes === "number" && freeBytes > 0 && freeBytes < LOW_STORAGE_BYTES) {
      lastLowStorageWarningAt = now;
      const freeMB = (freeBytes / 1024 / 1024).toFixed(0);
      alert(
        `⚠️ Device storage is getting low (about ${freeMB} MB free).\n\n` +
          `Please export harvest photos and move them off the device regularly.`
      );
    }
  } catch (e) {
    // If Device plugin fails, just log; app still works.
    console.warn("Unable to read device storage info", e);
  }
}

// photoDataUrls: array of data:image/jpeg;base64,...
export async function addPhotosForItem(itemId, photoDataUrls) {
  if (!photoDataUrls || photoDataUrls.length === 0) return;

  // 1) Before saving, check if device storage is low and warn once in a while
  await checkLowStorageOnce();

  const all = loadAll();
  if (!all[itemId]) {
    all[itemId] = { itemId, photos: [] };
  }
  const entry = all[itemId];
  const now = new Date().toISOString();

  const existingNames = new Set(entry.photos.map((p) => p.fileName));

  // Avoid spamming alerts if multiple photos fail in one batch
  let writeErrorShown = false;

  for (const dataUrl of photoDataUrls) {
    const fileName = buildNextFileName(itemId, existingNames);

    let path = null;
    let storage = "dataUrl";
    let storedDataUrl = dataUrl;

    if (HAS_FILESYSTEM) {
      try {
        const base64Data = dataUrl.split(",")[1];
        path = `harvest/${itemId}/${fileName}`;

        await Filesystem.writeFile({
          path,
          data: base64Data,
          directory: Directory.Data,
          recursive: true,
        });

        storage = "filesystem";
        storedDataUrl = undefined; // no big base64 in localStorage
      } catch (e) {
        console.error(
          "Failed to write harvest photo to filesystem, fallback to dataUrl",
          e
        );

        if (!writeErrorShown) {
          writeErrorShown = true;

          const msg = String(e || "");
          if (msg.includes("ENOSPC") || msg.toLowerCase().includes("no space")) {
            alert(
              "❌ Failed to save harvest photos to device storage.\n\n" +
                "It looks like the device storage is FULL.\n" +
                "Please export your harvest photos ZIP, move it to your PC, and free up space on this phone."
            );
          } else {
            alert(
              "❌ Failed to save harvest photos to device storage.\n\n" +
                "Photos from this session will be kept only inside the app (local storage), " +
                "and may be lost if browser data is cleared."
            );
          }
        }

        // Fallback to dataUrl in localStorage so we don't lose the photo completely
        path = null;
        storage = "dataUrl";
        storedDataUrl = dataUrl;
      }
    }

    entry.photos.push({
      id: `${itemId}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      fileName,
      path,
      storage,
      ...(storedDataUrl ? { dataUrl: storedDataUrl } : {}),
      takenAt: now,
    });
  }

  saveAll(all);
}

export function getHarvestForItem(itemId) {
  const all = loadAll();
  return all[itemId] || { itemId, photos: [] };
}

export function getAllHarvests() {
  return loadAll();
}

export async function clearAllHarvests() {
  const all = loadAll();

  if (HAS_FILESYSTEM) {
    const itemIds = Object.keys(all);
    for (const itemId of itemIds) {
      const entry = all[itemId];
      const photos = entry.photos || [];
      for (const p of photos) {
        if (p.path) {
          try {
            await Filesystem.deleteFile({
              path: p.path,
              directory: Directory.Data,
            });
          } catch (e) {
            console.warn("Failed to delete harvest photo file", p.path, e);
          }
        }
      }
    }

    try {
      await Filesystem.rmdir({
        path: "harvest",
        directory: Directory.Data,
        recursive: true,
      });
    } catch (e) {
      // ignore
    }
  }

  saveAll({});
}
