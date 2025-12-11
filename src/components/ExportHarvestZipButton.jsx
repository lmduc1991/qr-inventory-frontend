// src/components/ExportHarvestZipButton.jsx
import JSZip from "jszip";
import { saveAs } from "file-saver";
import { getAllHarvests, clearAllHarvests } from "../harvestStore";
import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory } from "@capacitor/filesystem";

// helper: convert base64 (no header) to Blob
function base64ToBlob(base64, mime = "image/jpeg") {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

// helper: convert "data:image/jpeg;base64,..." to Blob
function dataUrlToBlob(dataUrl) {
  const [header, base64] = dataUrl.split(",");
  const match = header.match(/data:(.*);base64/);
  const mime = match ? match[1] : "image/jpeg";
  return base64ToBlob(base64, mime);
}

const HAS_FILESYSTEM =
  typeof Capacitor !== "undefined" &&
  typeof Capacitor.isNativePlatform === "function" &&
  Capacitor.isNativePlatform();

export default function ExportHarvestZipButton() {
  const handleExport = async () => {
    try {
      const all = getAllHarvests();
      const itemIds = Object.keys(all);

      if (itemIds.length === 0) {
        alert("No harvest photos stored on this device.");
        return;
      }

      let totalPhotos = 0;
      for (const itemId of itemIds) {
        totalPhotos += (all[itemId].photos || []).length;
      }
      if (totalPhotos === 0) {
        alert("No harvest photos stored on this device.");
        return;
      }

      const zip = new JSZip();

      for (const itemId of itemIds) {
        const entry = all[itemId];
        const photos = entry.photos || [];

        for (const p of photos) {
          const name = p.fileName || `${itemId}.jpg`;
          const pathInZip = `${itemId}/${name}`;

          let blob = null;

          // Try reading from filesystem first
          if (HAS_FILESYSTEM && p.path) {
            try {
              const res = await Filesystem.readFile({
                path: p.path,
                directory: Directory.Data,
              });
              blob = base64ToBlob(res.data, "image/jpeg");
            } catch (e) {
              console.warn("readFile failed, fallback to dataUrl", e);
            }
          }

          // Fallback to dataUrl
          if (!blob && p.dataUrl) {
            try {
              blob = dataUrlToBlob(p.dataUrl);
            } catch (e) {
              console.warn("dataUrlToBlob failed", e);
            }
          }

          if (!blob) {
            console.warn("Skipping photo with no data", p);
            continue;
          }

          zip.file(pathInZip, blob);
        }
      }

      const ts = new Date().toISOString().replace(/[:.]/g, "-");
      const filename = `harvest_photos_${ts}.zip`;

      if (HAS_FILESYSTEM) {
        // ✅ Native app: save ZIP to public Documents folder
        try {
          const base64Zip = await zip.generateAsync({ type: "base64" });

          await Filesystem.writeFile({
            path: filename,
            data: base64Zip,
            directory: Directory.Documents,
            recursive: true,
          });

          alert(
            `Export completed.\n\n` +
              `Saved as:\n${filename}\n\n` +
              `On your phone, open "Files" / "My Files" → "Documents".`
          );
        } catch (e) {
          console.error(
            "Failed Documents write, falling back to browser download",
            e
          );
          const blob = await zip.generateAsync({ type: "blob" });
          saveAs(blob, filename);
          alert(
            "Export completed (browser download fallback).\n\n" +
              `ZIP filename: ${filename}`
          );
        }
      } else {
        // 💻 Browser / desktop: normal download
        const blob = await zip.generateAsync({ type: "blob" });
        saveAs(blob, filename);
        alert(
          "Export completed.\n\n" +
            `ZIP file "${filename}" should be in your default download folder.`
        );
      }

      // 🔔 Ask to clear local harvest photos AFTER successful export
      if (
        window.confirm(
          "Do you want to clear all stored harvest photos from this device now?"
        )
      ) {
        await clearAllHarvests();
      }
    } catch (e) {
      console.error(e);
      alert("Failed to create or save ZIP:\n\n" + (e.message || e));
    }
  };

  return (
    <button
      onClick={handleExport}
      style={{
        padding: "0.4rem 0.8rem",
        borderRadius: 4,
        border: "1px solid #6c757d",
        backgroundColor: "#f8f9fa",
        cursor: "pointer",
        fontSize: "0.85rem",
        marginLeft: 8,
      }}
    >
      Export Harvest Photos (ZIP)
    </button>
  );
}
