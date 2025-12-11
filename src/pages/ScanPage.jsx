// src/pages/ScanPage.jsx
import { useEffect, useRef, useState } from "react";
import { Html5QrcodeScanner } from "html5-qrcode";
import { getItemById, updateItem } from "../api";
import HarvestCapture from "../components/HarvestCapture";
import ExportHarvestZipButton from "../components/ExportHarvestZipButton";

// All editable/display fields (except id & item_id)
const FIELDS = [
  ["prior_2026_item_id", "Prior 2026 White Code"],
  ["direct_mother_code", "Direct Mother Code"],
  ["original_mother_code", "Original Mother Code"],
  ["generation", "Generation"],
  ["origin", "Origin"],
  ["variety_name", "Variety Name"],
  ["variety_code", "Variety Code"],
  ["clone", "Clone"],
  ["label", "Label"],
  ["wood_type", "Wood Type"],
  ["house", "House"],
  ["location_row", "Row"],
  ["row_coordinate", "Row Coordinate"],
  ["plant_health_status", "Plant Health Status"],
  ["propagation_year", "Propagation Year"],
  ["note", "Note"],
];

export default function ScanPage({ isOnline }) {
  const [scanResult, setScanResult] = useState("");
  const [item, setItem] = useState(null);
  const [editData, setEditData] = useState({});
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [harvestOpen, setHarvestOpen] = useState(false);

  const scannerRef = useRef(null);
  const lastScanRef = useRef("");
  const [scannerRunning, setScannerRunning] = useState(false);

  const stopScanner = () => {
    if (scannerRef.current) {
      scannerRef.current.clear().catch(() => {});
      scannerRef.current = null;
    }
    setScannerRunning(false);
  };

  const startScanner = () => {
    if (scannerRef.current || scannerRunning) return;

    // Make QR box a bit larger on bigger screens,
    // so small printed codes still take more of the frame.
    const isSmallScreen = window.innerWidth < 768;
    const qrboxSize = isSmallScreen
      ? Math.floor(window.innerWidth * 0.6) // ~60% of width on phone
      : 300; // bigger box on desktop/tablet

    const scanner = new Html5QrcodeScanner(
      "reader",
      {
        fps: 15,
        qrbox: qrboxSize,
        experimentalFeatures: {
          useBarCodeDetectorIfSupported: true,
        },
      },
      false
    );

    scanner.render(
      async (decodedText) => {
        // Avoid repeat firing for the same code immediately
        if (decodedText === lastScanRef.current) {
          return;
        }
        lastScanRef.current = decodedText;

        // Stop camera after one successful scan
        stopScanner();

        setScanResult(decodedText);
        setError("");

        if (!isOnline) {
          // Offline: we only know the QR itself.
          setItem({ item_id: decodedText });
          setEditData({});
          setIsEditing(false);
          setError(
            "You are offline. QR was scanned, but item details cannot be loaded from the server."
          );
          return;
        }

        try {
          const data = await getItemById(decodedText);
          setItem(data || { item_id: decodedText });

          const filled = {};
          FIELDS.forEach(([key]) => {
            filled[key] = (data && data[key]) || "";
          });
          setEditData(filled);
          setIsEditing(false);
        } catch (e) {
          setItem({ item_id: decodedText });
          setEditData({});
          setIsEditing(false);
          setError(e.message || "Failed to load item from server.");
        }
      },
      () => {
        // ignore scan errors per frame
      }
    );

    scannerRef.current = scanner;
    setScannerRunning(true);
  };

  useEffect(() => {
    // Cleanup when leaving ScanPage
    return () => {
      if (scannerRef.current) {
        scannerRef.current.clear().catch(() => {});
        scannerRef.current = null;
      }
    };
  }, []);

  const handleScanAnother = () => {
    setScanResult("");
    setItem(null);
    setEditData({});
    setIsEditing(false);
    setError("");
    setHarvestOpen(false);
    startScanner();
  };

  const handleFieldChange = (key, value) => {
    setEditData((prev) => ({
      ...prev,
      [key]: value,
    }));
  };

  const handleEditClick = () => {
    if (!item) return;
    if (!isOnline) {
      setError("You are offline. Item details cannot be edited.");
      return;
    }
    const filled = {};
    FIELDS.forEach(([key]) => {
      filled[key] = (item && item[key]) || "";
    });
    setEditData(filled);
    setIsEditing(true);
    setError("");
  };

  const handleSave = async () => {
    if (!item) return;

    if (!isOnline) {
      setError("You are offline. Changes cannot be saved to the server.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      await updateItem(item.item_id, editData);
      setItem((prev) => ({ ...(prev || {}), ...editData }));
      setIsEditing(false);
    } catch (e) {
      setError(e.message || "Failed to save changes.");
    } finally {
      setSaving(false);
    }
  };

  const hasScanned = !!scanResult || !!item;
  const effectiveItemId = (item && item.item_id) || scanResult || "";


  return (
    <div className="page scan-page">
      <h2>Scan</h2>

      {/* Camera controls */}
      <div
        style={{
          display: "flex",
          gap: "0.5rem",
          marginBottom: "0.75rem",
          flexWrap: "wrap",
        }}
      >
        <button
          type="button"
          onClick={startScanner}
          disabled={scannerRunning}
          style={{
            padding: "0.4rem 0.8rem",
            borderRadius: 4,
            border: "1px solid #0d6efd",
            backgroundColor: "#e7f1ff",
            fontSize: "0.9rem",
            cursor: scannerRunning ? "default" : "pointer",
          }}
        >
          {scannerRunning ? "Camera running..." : "Start scan"}
        </button>

        <button
          type="button"
          onClick={stopScanner}
          disabled={!scannerRunning}
          style={{
            padding: "0.4rem 0.8rem",
            borderRadius: 4,
            border: "1px solid #6c757d",
            backgroundColor: "#f8f9fa",
            fontSize: "0.9rem",
            cursor: !scannerRunning ? "default" : "pointer",
          }}
        >
          Stop camera
        </button>

        {hasScanned && (
          <button
            type="button"
            onClick={handleScanAnother}
            style={{
              padding: "0.4rem 0.8rem",
              borderRadius: 4,
              border: "1px solid #198754",
              backgroundColor: "#d1e7dd",
              fontSize: "0.9rem",
              cursor: "pointer",
            }}
          >
            Scan other QR
          </button>
        )}

        <div style={{ marginLeft: "auto" }}>
          <ExportHarvestZipButton />
        </div>
      </div>

      {/* QR reader area */}
      <div
        id="reader"
        style={{
          width: "100%",
          maxWidth: 400,
          marginBottom: "0.75rem",
        }}
      />

      {error && (
        <p style={{ color: "red", fontSize: "0.85rem", marginTop: 0 }}>
          {error}
        </p>
      )}

      {/* Scanned basic info */}
      {scanResult && (
        <div
          style={{
            marginBottom: "0.5rem",
            padding: "0.5rem 0.75rem",
            borderRadius: 4,
            backgroundColor: "#f8f9fa",
            border: "1px solid #e2e3e5",
          }}
        >
          <strong>White Code:</strong> {scanResult}
        </div>
      )}

      {/* Item details + edit form */}
      {item && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "0.75rem",
          }}
        >
          <div
            style={{
              display: "flex",
              gap: "0.5rem",
              flexWrap: "wrap",
              alignItems: "center",
            }}
          >
            <span style={{ fontWeight: 600 }}>
              Item ID:&nbsp;{item.item_id}
            </span>
            {!isEditing && (
              <button
                type="button"
                onClick={handleEditClick}
                style={{
                  padding: "0.3rem 0.7rem",
                  borderRadius: 4,
                  border: "1px solid #0d6efd",
                  backgroundColor: "#e7f1ff",
                  fontSize: "0.85rem",
                  cursor: "pointer",
                }}
              >
                Edit
              </button>
            )}
            {effectiveItemId && (
              <button
                type="button"
                onClick={() => setHarvestOpen(true)}
                style={{
                  padding: "0.3rem 0.7rem",
                  borderRadius: 4,
                  border: "1px solid #198754",
                  backgroundColor: "#d1e7dd",
                  fontSize: "0.85rem",
                  cursor: "pointer",
                }}
              >
                Harvest
              </button>
            )}
          </div>

          {/* Read-only view or edit form */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: "0.5rem 1rem",
            }}
          >
            {FIELDS.map(([key, label]) => (
              <div key={key} style={{ display: "flex", flexDirection: "column" }}>
                <label
                  style={{
                    fontSize: "0.8rem",
                    marginBottom: "0.15rem",
                    fontWeight: 500,
                  }}
                >
                  {label}
                </label>
                {isEditing ? (
                  <input
                    type="text"
                    value={editData[key] ?? ""}
                    onChange={(e) => handleFieldChange(key, e.target.value)}
                    style={{
                      padding: "0.25rem 0.35rem",
                      borderRadius: 4,
                      border: "1px solid #ced4da",
                      fontSize: "0.85rem",
                    }}
                  />
                ) : (
                  <div
                    style={{
                      padding: "0.25rem 0.35rem",
                      borderRadius: 4,
                      border: "1px solid #e9ecef",
                      backgroundColor: "#f8f9fa",
                      fontSize: "0.85rem",
                      minHeight: "1.6rem",
                    }}
                  >
                    {item[key] ?? ""}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Save / Cancel buttons */}
          {isEditing && (
            <div
              style={{
                marginTop: "0.5rem",
                display: "flex",
                gap: "0.5rem",
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                style={{
                  padding: "0.35rem 0.9rem",
                  borderRadius: 4,
                  border: "1px solid #198754",
                  backgroundColor: "#d1e7dd",
                  fontSize: "0.9rem",
                  cursor: saving ? "default" : "pointer",
                }}
              >
                {saving ? "Saving..." : "Save"}
              </button>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                style={{
                  padding: "0.35rem 0.9rem",
                  borderRadius: 4,
                  border: "1px solid #6c757d",
                  backgroundColor: "#f8f9fa",
                  fontSize: "0.9rem",
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}

      {/* Harvest modal */}
      {harvestOpen && effectiveItemId && (
        <HarvestCapture
          itemId={effectiveItemId}
          onDone={() => setHarvestOpen(false)}
        />
      )}
    </div>
  );
}
