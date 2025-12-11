// src/pages/BulkScanPage.jsx
import { useEffect, useRef, useState } from "react";
import { Html5QrcodeScanner } from "html5-qrcode";
import { getItemById, updateItem } from "../api";

// All columns we allow bulk update (same as ItemsPage columns except id & item_id)
const BULK_FIELDS = [
  { key: "prior_2026_item_id", label: "Prior 2026 White Code" },
  { key: "direct_mother_code", label: "Direct Mother Code" },
  { key: "original_mother_code", label: "Original Mother Code" },
  { key: "generation", label: "Generation" },
  { key: "origin", label: "Origin" },
  { key: "variety_name", label: "Variety Name" },
  { key: "variety_code", label: "Variety Code" },
  { key: "clone", label: "Clone" },
  { key: "label", label: "Label" },
  { key: "wood_type", label: "Wood Type" },
  { key: "house", label: "House" },
  { key: "location_row", label: "Row" },
  { key: "row_coordinate", label: "Row Coordinate" },
  { key: "plant_health_status", label: "Plant Health Status" },
  { key: "propagation_year", label: "Propagation Year" },
  { key: "note", label: "Note" },
];

function createEmptyBulkForm() {
  const obj = {};
  BULK_FIELDS.forEach((f) => {
    obj[f.key] = "";
  });
  return obj;
}

export default function BulkScanPage({ isOnline }) {
  const [scannerRunning, setScannerRunning] = useState(false);
  const scannerRef = useRef(null);
  const lastScanRef = useRef("");

  const [scannedItems, setScannedItems] = useState([]); // [{ item_id, status, item }]
  const [bulkForm, setBulkForm] = useState(createEmptyBulkForm());

  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [bulkUpdating, setBulkUpdating] = useState(false);

  // ----- Scanner control -----

  const stopScanner = () => {
    if (scannerRef.current) {
      scannerRef.current.clear().catch(() => {});
      scannerRef.current = null;
    }
    setScannerRunning(false);
  };

  const startScanner = () => {
    if (scannerRef.current || scannerRunning) return;

    const isSmallScreen = window.innerWidth < 768;
    const qrboxSize = isSmallScreen
      ? Math.floor(window.innerWidth * 0.6)   // ~60% width on phone
      : 300;

    const scanner = new Html5QrcodeScanner(
      "bulk-reader",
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
        const text = decodedText.trim();
        if (!text) return;

        // Prevent flooding with same QR over and over
        if (text === lastScanRef.current) return;
        lastScanRef.current = text;

        setError("");
        setInfo("");

        // Add placeholder entry (if not already scanned)
        setScannedItems((prev) => {
          if (prev.some((e) => e.item_id === text)) {
            return prev;
          }
          return [
            ...prev,
            {
              item_id: text,
              status: isOnline ? "Loading..." : "Offline (details unavailable)",
              item: null,
            },
          ];
        });

        if (!isOnline) {
          // Offline: can't look up details
          return;
        }

        try {
          const item = await getItemById(text);
          setScannedItems((prev) =>
            prev.map((entry) =>
              entry.item_id === text
                ? { ...entry, item, status: "OK" }
                : entry
            )
          );
        } catch (e) {
          setScannedItems((prev) =>
            prev.map((entry) =>
              entry.item_id === text
                ? {
                    ...entry,
                    status: "Not found",
                  }
                : entry
            )
          );
        }
      },
      () => {
        // ignore per-frame errors
      }
    );

    scannerRef.current = scanner;
    setScannerRunning(true);
  };

  useEffect(() => {
    // Cleanup when leaving page
    return () => {
      if (scannerRef.current) {
        scannerRef.current.clear().catch(() => {});
        scannerRef.current = null;
      }
    };
  }, []);

  // ----- UI handlers -----

  const clearAll = () => {
    setScannedItems([]);
    setBulkForm(createEmptyBulkForm());
    setError("");
    setInfo("");
    lastScanRef.current = "";
  };

  const handleBulkChange = (field, value) => {
    setBulkForm((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const applyBulkUpdate = async () => {
    const payload = {};
    Object.entries(bulkForm).forEach(([key, val]) => {
      if (val.trim() !== "") {
        payload[key] = val.trim();
      }
    });

    if (Object.keys(payload).length === 0) {
      setError("Please fill at least one field for bulk update.");
      setInfo("");
      return;
    }

    const targets = scannedItems.filter((entry) => entry.item_id);
    if (!targets.length) {
      setError("No scanned items to update.");
      setInfo("");
      return;
    }

    if (!isOnline) {
      setError("You are offline. Bulk update requires server connection.");
      setInfo("");
      return;
    }

    setBulkUpdating(true);
    setError("");
    setInfo("");

    let ok = 0;
    let fail = 0;

    const updatedEntries = [];

    for (const entry of targets) {
      try {
        await updateItem(entry.item_id, payload);
        ok++;
        updatedEntries.push({
          ...entry,
          status: "Updated",
        });
      } catch (e) {
        fail++;
        updatedEntries.push({
          ...entry,
          status: e.message || "Update failed",
        });
      }
    }

    // Keep the order of previously scanned items
    setScannedItems((prev) =>
      prev.map((old) => {
        const found = updatedEntries.find((u) => u.item_id === old.item_id);
        return found || old;
      })
    );

    setInfo(`Bulk update complete: ${ok} OK, ${fail} failed.`);
    setBulkUpdating(false);
  };

  return (
    <div className="page bulk-page">
      <h2>Bulk Scan &amp; Update</h2>
      <p style={{ fontSize: "0.9rem", marginBottom: "0.75rem" }}>
        Scan multiple QR codes, review them, then apply the same update to all.
        The <strong>White Code (item_id)</strong> will <strong>not</strong> be
        changed.
      </p>

      {!isOnline && (
        <div
          style={{
            background: "#fff3cd",
            border: "1px solid #ffeeba",
            color: "#856404",
            padding: "0.5rem 0.75rem",
            borderRadius: 6,
            marginBottom: "0.75rem",
            fontSize: "0.85rem",
          }}
        >
          You are currently offline. You can still scan codes, but item details
          and bulk updates will not work until you are online again.
        </div>
      )}

      {error && (
        <div
          style={{
            background: "#f8d7da",
            border: "1px solid #f5c6cb",
            color: "#721c24",
            padding: "0.5rem 0.75rem",
            borderRadius: 6,
            marginBottom: "0.5rem",
            fontSize: "0.85rem",
          }}
        >
          {error}
        </div>
      )}

      {info && (
        <div
          style={{
            background: "#d1e7dd",
            border: "1px solid #badbcc",
            color: "#0f5132",
            padding: "0.5rem 0.75rem",
            borderRadius: 6,
            marginBottom: "0.5rem",
            fontSize: "0.85rem",
          }}
        >
          {info}
        </div>
      )}

      <div className="scan-layout">
        {/* LEFT: Scanner + controls */}
        <div className="scan-left">
          <div
            id="bulk-reader"
            style={{
              width: "100%",
              maxWidth: 360,
              marginBottom: "0.75rem",
            }}
          />

          <button
            type="button"
            className="primary"
            onClick={startScanner}
            disabled={scannerRunning}
          >
            {scannerRunning ? "Camera running..." : "Start camera"}
          </button>

          <button
            type="button"
            onClick={stopScanner}
            disabled={!scannerRunning}
          >
            Stop camera
          </button>

          <button
            type="button"
            className="danger"
            onClick={clearAll}
            disabled={!scannedItems.length && !Object.values(bulkForm).some((v) => v)}
          >
            Clear scanned list &amp; form
          </button>
        </div>

        {/* RIGHT: Scanned table + bulk form */}
        <div className="scan-right">
          <section style={{ marginBottom: "1rem" }}>
            <h3 style={{ marginBottom: "0.4rem", fontSize: "1rem" }}>
              Scanned items ({scannedItems.length})
            </h3>

            {scannedItems.length === 0 ? (
              <p style={{ fontSize: "0.85rem", color: "#6c757d" }}>
                No items scanned yet. Start the camera and scan some QR codes.
              </p>
            ) : (
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>White Code</th>
                      <th>Status</th>
                      <th>Variety</th>
                      <th>House</th>
                      <th>Row</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scannedItems.map((entry) => (
                      <tr key={entry.item_id}>
                        <td>{entry.item_id}</td>
                        <td>{entry.status}</td>
                        <td>
                          {entry.item
                            ? entry.item.variety_name || entry.item.variety_code
                            : "-"}
                        </td>
                        <td>{entry.item ? entry.item.house || "-" : "-"}</td>
                        <td>
                          {entry.item
                            ? entry.item.location_row || entry.item.row_coordinate || "-"
                            : "-"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section>
            <h3 style={{ marginBottom: "0.4rem", fontSize: "1rem" }}>
              Bulk update fields
            </h3>
            <p
              style={{
                fontSize: "0.8rem",
                color: "#6c757d",
                marginBottom: "0.6rem",
              }}
            >
              Fill only the fields you want to change. Leave others empty to
              skip them.
            </p>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: "0.5rem 0.75rem",
                marginBottom: "0.75rem",
              }}
            >
              {BULK_FIELDS.map((field) => (
                <div key={field.key} style={{ display: "flex", flexDirection: "column" }}>
                  <label
                    htmlFor={field.key}
                    style={{
                      fontSize: "0.8rem",
                      marginBottom: "0.2rem",
                      color: "#374151",
                    }}
                  >
                    {field.label}
                  </label>
                  <input
                    id={field.key}
                    type="text"
                    value={bulkForm[field.key]}
                    onChange={(e) =>
                      handleBulkChange(field.key, e.target.value)
                    }
                    placeholder="Leave empty to skip"
                  />
                </div>
              ))}
            </div>

            <button
              type="button"
              className="primary"
              onClick={applyBulkUpdate}
              disabled={bulkUpdating}
            >
              {bulkUpdating ? "Updating..." : "Apply bulk update"}
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
