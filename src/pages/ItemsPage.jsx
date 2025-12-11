// src/pages/ItemsPage.jsx
import { useEffect, useMemo, useState } from "react";
import {
  getAllItems,
  queryItemsSql,
  API_BASE_URL,
  createItem,
  uploadItemsExcel,
  getItemById,
  updateItem,
  deleteItem,
  bulkDeleteItems,
} from "../api";
import { Trash2, History } from "lucide-react";
import { useNavigate } from "react-router-dom";

const COLUMNS = [
  { key: "id", label: "ID" },
  { key: "item_id", label: "White Code" },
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
  { key: "plant_health_status", label: "Health" },
  { key: "propagation_year", label: "Prop Year" },
  { key: "note", label: "Note" },
];

const SEARCH_COLUMNS = COLUMNS.map((c) => c.key);
const ROWS_PER_PAGE = 100;
const TABLE_MIN_WIDTH = 1400;
// Use new item_id if present, otherwise fall back to prior_2026_item_id
const getRowKey = (row) => row.item_id || row.prior_2026_item_id || "";

// All editable fields (same as Scan / Bulk Scan, except id / item_id)
const FIELD_CONFIG = [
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
  ["location_row", "Location / Row"],
  ["row_coordinate", "Row Coordinate"],
  ["plant_health_status", "Plant Health Status"],
  ["propagation_year", "Propagation Year"],
  ["note", "Note"],
];

// small button styles used inside table / toolbars
const tinyBtn = {
  padding: "4px 8px",
  fontSize: "0.75rem",
  borderRadius: 6,
  border: "1px solid #ced4da",
  backgroundColor: "#f8f9fa",
  cursor: "pointer",
  whiteSpace: "nowrap",
};

const btnGray = {
  padding: "8px 12px",
  borderRadius: 8,
  border: "1px solid #ced4da",
  backgroundColor: "#f8f9fa",
  cursor: "pointer",
  fontSize: "0.9rem",
};

const btnBlue = {
  ...btnGray,
  borderColor: "#0d6efd",
  backgroundColor: "#0d6efd",
  color: "#fff",
};

const btnRed = {
  ...btnGray,
  borderColor: "#dc3545",
  backgroundColor: "#dc3545",
  color: "#fff",
};

const btnOutlineBlue = {
  ...btnGray,
  borderColor: "#0d6efd",
  backgroundColor: "#fff",
  color: "#0d6efd",
};

const panelStyle = {
  marginTop: 12,
  padding: 10,
  borderRadius: 10,
  border: "1px solid #e5e7eb",
  background: "#f9fafb",
};

// common header cell style
const baseThStyle = {
  padding: "8px 10px",
  borderBottom: "1px solid #e5e7eb",
  background: "#f1f5f9",
  whiteSpace: "nowrap",
};

// first header row (column labels)
const headerThStyle = {
  ...baseThStyle,
  position: "sticky",
  top: 0,
  zIndex: 2,
};

// second header row (Filter inputs) – sits below the labels
const filterThStyle = {
  ...baseThStyle,
  position: "sticky",
  top: 34, // you can tweak this number if it overlaps
  zIndex: 1,
};

const tdStyle = {
  padding: "6px 8px",
  borderBottom: "1px solid #f1f5f9",
  whiteSpace: "nowrap",
  fontSize: "0.85rem",
};

function Toasts({ toasts }) {
  if (!toasts.length) return null;
  return (
    <div
      style={{
        position: "fixed",
        right: 12,
        bottom: 12,
        display: "flex",
        flexDirection: "column",
        gap: 6,
        zIndex: 2000,
      }}
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          style={{
            padding: "8px 10px",
            borderRadius: 8,
            fontSize: "0.85rem",
            background:
              t.type === "error"
                ? "#fee2e2"
                : t.type === "success"
                ? "#d1fae5"
                : "#e5e7eb",
            border:
              t.type === "error"
                ? "1px solid #ef4444"
                : t.type === "success"
                ? "1px solid #10b981"
                : "1px solid #9ca3af",
          }}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}

export default function ItemsPage() {
  const navigate = useNavigate();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [filters, setFilters] = useState({});
  const [sortConfig, setSortConfig] = useState({
    key: "item_id",
    direction: "asc",
  });
  const [currentPage, setCurrentPage] = useState(1);

  const [sqlText, setSqlText] = useState("");
  const [sqlError, setSqlError] = useState("");
  const [sqlMode, setSqlMode] = useState(false);

  const [refreshFlag, setRefreshFlag] = useState(0);

  const [showManagePanel, setShowManagePanel] = useState(false);
  const [manageMode, setManageMode] = useState("add");

  const [selectedIds, setSelectedIds] = useState(new Set());

  const [busyDelete, setBusyDelete] = useState(false);
  const [confirm, setConfirm] = useState(null); // { title, message, onConfirm }

  // Admin key stored in localStorage
  const [adminKey, setAdminKey] = useState(
    () => localStorage.getItem("qr_admin_key") || ""
  );
  const saveAdminKey = (k) => {
    setAdminKey(k);
    localStorage.setItem("qr_admin_key", k);
  };
  const clearAdminKey = () => {
    setAdminKey("");
    localStorage.removeItem("qr_admin_key");
  };

  // Toast system
  const [toasts, setToasts] = useState([]);
  const pushToast = (type, text, ms = 2500) => {
    const id = Math.random().toString(36).slice(2);
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, ms);
  };

  useEffect(() => {
    const loadAllItems = () => {
      setLoading(true);
      setError("");
      getAllItems()
        .then((data) => {
          setItems(data);
          setLoading(false);
          setSqlMode(false);
          setSqlError("");
        })
        .catch((err) => {
          setError(err.message || "Error loading items");
          setLoading(false);
        });
    };

    loadAllItems();
  }, [refreshFlag]);

  // reset to page 1 when filters/search change
  useEffect(() => setCurrentPage(1), [searchQuery, filters]);

  const filteredAndSorted = useMemo(() => {
    let data = [...items];

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      data = data.filter((item) =>
        SEARCH_COLUMNS.some((col) => {
          const value = item[col];
          if (value === null || value === undefined) return false;
          return String(value).toLowerCase().includes(q);
        })
      );
    }

    Object.entries(filters).forEach(([key, value]) => {
      const f = value.trim().toLowerCase();
      if (!f) return;
      data = data.filter((item) => {
        const v = item[key];
        if (v === null || v === undefined) return false;
        return String(v).toLowerCase().includes(f);
      });
    });

    if (sortConfig && sortConfig.key) {
      const { key, direction } = sortConfig;
      data.sort((a, b) => {
        const va = a[key];
        const vb = b[key];

        if (va == null && vb == null) return 0;
        if (va == null) return 1;
        if (vb == null) return -1;

        const na = Number(va);
        const nb = Number(vb);
        if (!Number.isNaN(na) && !Number.isNaN(nb)) {
          return direction === "asc" ? na - nb : nb - na;
        }

        const sa = String(va).toLowerCase();
        const sb = String(vb).toLowerCase();
        if (sa < sb) return direction === "asc" ? -1 : 1;
        if (sa > sb) return direction === "asc" ? 1 : -1;
        return 0;
      });
    }

    return data;
  }, [items, searchQuery, filters, sortConfig]);

  // Pagination
  const totalRows = filteredAndSorted.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / ROWS_PER_PAGE));
  const startIndex = (currentPage - 1) * ROWS_PER_PAGE;
  const pageItems = filteredAndSorted.slice(
    startIndex,
    startIndex + ROWS_PER_PAGE
  );

  // selection helpers (checkboxes in each row)
  const toggleSelect = (itemId) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };


  const selectAllOnPage = () => {
    const idsOnPage = pageItems.map((x) => getRowKey(x)).filter(Boolean);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      idsOnPage.forEach((id) => next.add(id));
      return next;
    });
  };

  const unselectAllOnPage = () => {
    setSelectedIds(new Set());
  };

  const openConfirm = (payload) => setConfirm(payload);
  const closeConfirm = () => setConfirm(null);

  const ensureAdminKey = () => {
  if (!adminKey || !adminKey.trim()) {
    pushToast("error", "Admin key is required for delete.");
    return false;
  }
  return true;
  };


  // single delete
  const handleDeleteOne = (itemId) => {
    if (!ensureAdminKey()) return;
    openConfirm({
      title: "Delete item?",
      message: `Are you sure you want to delete White Code "${itemId}"?\nThis cannot be undone.`,
      onConfirm: async () => {
        closeConfirm();
        setBusyDelete(true);
        try {
          await deleteItem(itemId, adminKey);
        // 👇 NEW: remove it from current list immediately
          setItems((prev) =>
            prev.filter(
              (row) =>
                row.item_id !== itemId &&
                row.prior_2026_item_id !== itemId
            )
          );
          pushToast("success", `Deleted ${itemId}`);
          clearSelection();
          setRefreshFlag((f) => f + 1);
        } catch (e) {
          pushToast("error", e.message || "Delete failed");
        } finally {
          setBusyDelete(false);
        }
      },
    });
  };

  // bulk delete
  const handleDeleteSelected = () => {
    if (selectedIds.size === 0) {
      pushToast("info", "No items selected");
      return;
    }
    const ids = Array.from(selectedIds);
    if (!ensureAdminKey()) return;

    openConfirm({
      title: `Delete ${ids.length} items?`,
      message: `You are about to delete:\n\n${ids.join(
        ", "
      )}\n\nThis cannot be undone.`,
      onConfirm: async () => {
        closeConfirm();
        setBusyDelete(true);
        try {
          await bulkDeleteItems(ids, adminKey);
          // 👇 NEW: remove all deleted rows from current list
          setItems((prev) =>
            prev.filter(
              (row) =>
                !ids.includes(row.item_id) &&
                !ids.includes(row.prior_2026_item_id)
            )
          );
          pushToast("success", `Deleted ${ids.length} items`);
          clearSelection();
          setRefreshFlag((f) => f + 1);
        } catch (e) {
          pushToast("error", e.message || "Bulk delete failed");
        } finally {
          setBusyDelete(false);
        }
      },
    });
  };

  const handleHeaderClick = (key) => {
    setSortConfig((prev) => {
      if (!prev || prev.key !== key) return { key, direction: "asc" };
      if (prev.direction === "asc") return { key, direction: "desc" };
      return null;
    });
  };

  const handleFilterChange = (key, value) =>
    setFilters((prev) => ({ ...prev, [key]: value }));

  const exportToCsv = () => {
    const rows = filteredAndSorted;
    if (!rows.length) {
      pushToast("info", "No data to export.");
      return;
    }

    const headers = COLUMNS.map((c) => c.label);
    const keys = COLUMNS.map((c) => c.key);

    const csvLines = [];
    csvLines.push(headers.join(","));

    for (const row of rows) {
      const line = keys
        .map((key) => {
          let value = row[key];
          if (value === null || value === undefined) value = "";
          const s = String(value).replace(/"/g, '""');
          return `"${s}"`;
        })
        .join(",");
      csvLines.push(line);
    }

    const csvContent = csvLines.join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    a.download = `qr_inventory_export_${ts}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    pushToast("success", "CSV exported");
  };

  const runSqlQuery = async () => {
    const sql = sqlText.trim();
    if (!sql) {
      setSqlError("SQL is empty.");
      return;
    }
    try {
      setSqlError("");
      const data = await queryItemsSql(sql);
      setItems(data);
      setSqlMode(true);
      setCurrentPage(1);
    } catch (e) {
      setSqlError(e.message || "SQL query failed");
    }
  };

  const clearSqlAndReload = () => {
    setSqlText("");
    setSqlError("");
    setSqlMode(false);
    setRefreshFlag((f) => f + 1);
  };

  if (loading)
    return (
      <div className="page items-page">
        <p>Loading items…</p>
      </div>
    );

  if (error)
    return (
      <div className="page items-page">
        <p style={{ color: "red" }}>{error}</p>
      </div>
    );

  const currentSortKey = sortConfig?.key;
  const currentSortDir = sortConfig?.direction;
  const getRowKey = (row) => row.item_id || row.prior_2026_item_id || "";

  return (
    <>
      <div className="page items-page">
        <h2>All Items</h2>

        {/* Global search + export */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            alignItems: "center",
            marginBottom: 10,
          }}
        >
          <div style={{ flexGrow: 1, minWidth: 240 }}>
            <label
              style={{
                display: "block",
                fontSize: "0.85rem",
                marginBottom: 2,
              }}
            >
              Search (all columns)
            </label>
            <input
              type="text"
              placeholder="Type to search..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ width: "100%" }}
            />
          </div>

          <button onClick={exportToCsv} style={btnBlue}>
            Export filtered view (CSV)
          </button>
        </div>

        {/* Selection toolbar */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            marginBottom: 10,
          }}
        >
          <button onClick={selectAllOnPage} style={btnGray}>
            Select all on page
          </button>
          <button onClick={unselectAllOnPage} style={btnGray}>
            Unselect on page
          </button>

          <button
            onClick={handleDeleteSelected}
            style={{
              ...btnRed,
              opacity: busyDelete || selectedIds.size === 0 ? 0.6 : 1,
            }}
            disabled={busyDelete || selectedIds.size === 0}
          >
            {busyDelete
              ? "Deleting..."
              : `Remove Selected (${selectedIds.size})`}
          </button>

          {/* Admin key – required for delete */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              flexWrap: "wrap",
            }}
          >
            <span style={{ fontSize: "0.8rem" }}>Admin key:</span>
            <input
              type="password"
              value={adminKey}
              onChange={(e) => saveAdminKey(e.target.value)}
              style={{ maxWidth: 160 }}
              placeholder="Required for delete"
            />
            {adminKey && (
              <button onClick={clearAdminKey} style={tinyBtn}>
                Clear
              </button>
            )}
          </div>

          <button
            onClick={() => setShowManagePanel((prev) => !prev)}
            style={{
              ...btnOutlineBlue,
              backgroundColor: showManagePanel ? "#e7f1ff" : "white",
            }}
          >
            {showManagePanel
              ? "Hide Admin / Upload panel"
              : "Show Admin / Upload panel"}
          </button>
        </div>

        {/* Admin / upload panel */}
        {showManagePanel && (
          <div style={panelStyle}>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 8,
                marginBottom: 8,
                alignItems: "center",
              }}
            >
              <span
                style={{
                  fontWeight: 600,
                  marginRight: 8,
                }}
              >
                Admin panel:
              </span>

              <button
                style={{
                  ...btnOutlineBlue,
                  backgroundColor:
                    manageMode === "add" ? "#e7f1ff" : "white",
                }}
                onClick={() => setManageMode("add")}
              >
                Add new item
              </button>
              <button
                style={{
                  ...btnOutlineBlue,
                  backgroundColor:
                    manageMode === "update" ? "#e7f1ff" : "white",
                }}
                onClick={() => setManageMode("update")}
              >
                Edit existing item
              </button>
              <button
                style={{
                  ...btnOutlineBlue,
                  backgroundColor:
                    manageMode === "upload" ? "#e7f1ff" : "white",
                }}
                onClick={() => setManageMode("upload")}
              >
                Upload via Excel
              </button>

              {/* Excel template link */}
              <a
                href={`${API_BASE_URL}/api/items/template-excel`}
                style={{
                  fontSize: "0.85rem",
                  marginLeft: "auto",
                  textDecoration: "underline",
                }}
              >
                Download Excel template
              </a>
            </div>

            {manageMode === "add" && (
              <AddItemForm
                onSuccess={() => setRefreshFlag((f) => f + 1)}
              />
            )}
            {manageMode === "update" && (
              <UpdateItemForm
                onSuccess={() => setRefreshFlag((f) => f + 1)}
              />
            )}
            {manageMode === "upload" && (
              <UploadExcelForm
                onApplied={() => setRefreshFlag((f) => f + 1)}
              />
            )}
          </div>
        )}

        {/* SQL panel */}
        <div style={panelStyle}>
          <h4 style={{ marginTop: 0 }}>Advanced SQL (read-only)</h4>
          <p style={{ fontSize: "0.85rem", marginTop: 0 }}>
            e.g. <code>SELECT * FROM items WHERE house = '942'</code>
          </p>
          <textarea
            rows={3}
            value={sqlText}
            onChange={(e) => setSqlText(e.target.value)}
            style={{ width: "100%", marginBottom: 6 }}
            placeholder="Type a SELECT query on the items table..."
          />
          {sqlError && (
            <p style={{ color: "red", fontSize: "0.85rem" }}>{sqlError}</p>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button onClick={runSqlQuery} style={btnBlue}>
              Run SQL
            </button>
            <button onClick={clearSqlAndReload} style={btnGray}>
              Clear SQL &amp; reload all
            </button>
            {sqlMode && (
              <span style={{ fontSize: "0.85rem" }}>
                Showing SQL results (not all items).
              </span>
            )}
          </div>
        </div>

        {/* Table */}
        <div className="table-wrapper" style={{ marginTop: 12 }}>
          <table style={{ minWidth: TABLE_MIN_WIDTH }}>
            <thead>
              <tr>
                <th style={headerThStyle}>Select</th>
                <th style={headerThStyle}>Actions</th>
                {COLUMNS.map((col) => {
                  const isSorted = currentSortKey === col.key;
                  const arrow =
                    !isSorted || !currentSortDir
                      ? ""
                      : currentSortDir === "asc"
                      ? "▲"
                      : "▼";
                  return (
                    <th
                      key={col.key}
                      style={{ ...headerThStyle, cursor: "pointer" }}
                      onClick={() => handleHeaderClick(col.key)}
                    >
                      {col.label} {arrow}
                    </th>
                  );
                })}
              </tr>

              {/* Filter row (per column) */}
              <tr>
                <th style={filterThStyle}></th>
                <th style={filterThStyle}></th>
                {COLUMNS.map((col) => (
                  <th key={col.key} style={filterThStyle}>
                    <input
                      type="text"
                      placeholder="Filter"
                      value={filters[col.key] || ""}
                      onChange={(e) =>
                        handleFilterChange(col.key, e.target.value)
                      }
                      style={{
                        width: "100%",
                        fontSize: "0.75rem",
                        padding: "2px 4px",
                        boxSizing: "border-box",
                      }}
                    />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageItems.map((item) => {
                const rowKey = getRowKey(item); // item_id or prior_2026_item_id

                return (
                  <tr key={rowKey || item.id}>
                    {/* selection checkbox */}
                    <td style={tdStyle}>
                      <input
                        type="checkbox"
                        checked={selectedIds.has(rowKey)}
                        onChange={() => toggleSelect(rowKey)}
                      />
                    </td>

                    {/* actions */}
                    <td style={{ ...tdStyle, minWidth: 120 }}>
                      <button
                        type="button"
                        style={{
                          ...tinyBtn,
                          marginRight: 4,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                        }}
                        onClick={() =>
                          navigate(
                            `/items/${encodeURIComponent(rowKey)}/history`
                          )
                        }
                      >
                        <History size={14} />
                        <span>History</span>
                      </button>

                      <button
                        type="button"
                        style={{
                          ...tinyBtn,
                          borderColor: "#dc3545",
                          color: "#dc3545",
                        }}
                        onClick={() => handleDeleteOne(rowKey)}
                      >
                        <Trash2 size={14} />
                        <span>Delete</span>
                      </button>
                    </td>

                    {COLUMNS.map((col) => (
                      <td key={col.key} style={tdStyle}>
                        {item[col.key]}
                      </td>
                    ))}
                  </tr>
                );
              })}

              {pageItems.length === 0 && (
                <tr>
                  <td
                    colSpan={COLUMNS.length + 2}
                    style={{ ...tdStyle, textAlign: "center" }}
                  >
                    No items match your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div
          style={{
            marginTop: 10,
            display: "flex",
            gap: 8,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <span style={{ fontSize: "0.85rem" }}>
            Rows: <strong>{totalRows}</strong> • Page{" "}
            <strong>{currentPage}</strong> / {totalPages}
          </span>
          <div style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              style={btnGray}
              disabled={currentPage <= 1}
            >
              Previous
            </button>
            <button
              onClick={() =>
                setCurrentPage((p) => Math.min(totalPages, p + 1))
              }
              style={btnGray}
              disabled={currentPage >= totalPages}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* confirm dialog */}
      {confirm && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.4)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1500,
          }}
        >
          <div
            style={{
              background: "#fff",
              padding: 16,
              borderRadius: 10,
              maxWidth: 400,
              width: "90%",
            }}
          >
            <h3 style={{ marginTop: 0 }}>{confirm.title}</h3>
            <pre
              style={{
                whiteSpace: "pre-wrap",
                fontFamily: "inherit",
                fontSize: "0.9rem",
              }}
            >
              {confirm.message}
            </pre>
            <div
              style={{
                marginTop: 12,
                display: "flex",
                justifyContent: "flex-end",
                gap: 8,
              }}
            >
              <button onClick={closeConfirm} style={btnGray}>
                Cancel
              </button>
              <button onClick={confirm.onConfirm} style={btnRed}>
                Yes, delete
              </button>
            </div>
          </div>
        </div>
      )}

      <Toasts toasts={toasts} />
    </>
  );
}

/* ---------- Simple admin sub-forms ---------- */

function AddItemForm({ onSuccess }) {
  const [itemId, setItemId] = useState("");
  const [form, setForm] = useState(() =>
    Object.fromEntries(FIELD_CONFIG.map(([key]) => [key, ""]))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleChange = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    const trimmedId = itemId.trim();
    if (!trimmedId) {
      setError("White Code (item_id) is required.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        item_id: trimmedId,
        ...form,
      };
      await createItem(payload);
      setSuccess(`Item ${trimmedId} created.`);
      setItemId("");
      setForm(Object.fromEntries(FIELD_CONFIG.map(([key]) => [key, ""])));
      if (onSuccess) onSuccess();
    } catch (err) {
      setError(err.message || "Failed to create item.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <div style={{ minWidth: 200, flex: 1 }}>
          <label style={{ fontSize: "0.85rem" }}>White Code (item_id)</label>
          <input
            type="text"
            value={itemId}
            onChange={(e) => setItemId(e.target.value)}
            placeholder="Required"
            style={{ width: "100%" }}
          />
        </div>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: 8,
        }}
      >
        {FIELD_CONFIG.map(([key, label]) => (
          <div key={key}>
            <label style={{ fontSize: "0.8rem" }}>{label}</label>
            <input
              type="text"
              value={form[key] || ""}
              onChange={(e) => handleChange(key, e.target.value)}
              style={{ width: "100%" }}
            />
          </div>
        ))}
      </div>

      {error && <p style={{ color: "red", fontSize: "0.85rem" }}>{error}</p>}
      {success && (
        <p style={{ color: "green", fontSize: "0.85rem" }}>{success}</p>
      )}

      <button type="submit" style={{ ...btnBlue, alignSelf: "flex-start" }}>
        {saving ? "Saving…" : "Save new item"}
      </button>
    </form>
  );
}

function UpdateItemForm({ onSuccess }) {
  const [itemId, setItemId] = useState("");
  const [form, setForm] = useState(() =>
    Object.fromEntries(FIELD_CONFIG.map(([key]) => [key, ""]))
  );
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleChange = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const loadItem = async () => {
    const id = itemId.trim();
    if (!id) {
      setError("Enter a White Code first.");
      return;
    }
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const data = await getItemById(id);
      const loaded = {};
      FIELD_CONFIG.forEach(([key]) => {
        loaded[key] = data[key] ?? "";
      });
      setForm(loaded);
    } catch (e) {
      setError(e.message || "Failed to load item.");
      setForm(
        Object.fromEntries(FIELD_CONFIG.map(([key]) => [key, ""]))
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const id = itemId.trim();
    if (!id) {
      setError("Enter a White Code first.");
      return;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await updateItem(id, form);
      setSuccess(`Item ${id} updated.`);
      if (onSuccess) onSuccess();
    } catch (e) {
      setError(e.message || "Failed to update item.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <div style={{ minWidth: 200, flex: 1 }}>
          <label style={{ fontSize: "0.85rem" }}>White Code to edit</label>
          <input
            type="text"
            value={itemId}
            onChange={(e) => setItemId(e.target.value)}
            placeholder="Type White Code and click Load"
            style={{ width: "100%" }}
          />
        </div>
        <button
          type="button"
          onClick={loadItem}
          style={btnOutlineBlue}
          disabled={loading}
        >
          {loading ? "Loading…" : "Load current data"}
        </button>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: 8,
        }}
      >
        {FIELD_CONFIG.map(([key, label]) => (
          <div key={key}>
            <label style={{ fontSize: "0.8rem" }}>{label}</label>
            <input
              type="text"
              value={form[key] || ""}
              onChange={(e) => handleChange(key, e.target.value)}
              style={{ width: "100%" }}
            />
          </div>
        ))}
      </div>

      {error && <p style={{ color: "red", fontSize: "0.85rem" }}>{error}</p>}
      {success && (
        <p style={{ color: "green", fontSize: "0.85rem" }}>{success}</p>
      )}

      <button type="submit" style={{ ...btnBlue, alignSelf: "flex-start" }}>
        {saving ? "Saving…" : "Save changes"}
      </button>
    </form>
  );
}

function UploadExcelForm({ onApplied }) {
  const [file, setFile] = useState(null);
  const [mode, setMode] = useState("update");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      alert("Please pick a file first.");
      return;
    }
    setBusy(true);
    try {
      // single smart-upsert mode
      const res = await uploadItemsExcel({ file, mode: "upsert", token });
      alert(
        `Excel applied.\n\nInserted: ${res.inserted || 0}\nUpdated: ${res.updated || 0}\nSkipped: ${res.skipped || 0}`
      );
      onApplied?.();
    } catch (e) {
      alert(e.message || "Upload failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}
    >
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <input
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
      </div>
      <input
        type="text"
        placeholder="Optional admin token (if backend requires)"
        value={token}
        onChange={(e) => setToken(e.target.value)}
      />
      <button
        type="submit"
        style={{ ...btnBlue, alignSelf: "flex-start" }}
        disabled={busy}
      >
        {busy ? "Uploading…" : "Upload & apply Excel"}
      </button>
    </form>
  );
}
