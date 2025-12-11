// src/api.js

// Use the same hostname as the page (scan/app) is loaded from.
// On your PC & phone you'll open the app with http://192.168.40.8:5173,
// so API_BASE_URL becomes http://192.168.40.8:5000
let HOST = window.location.hostname;

// If running inside Capacitor or on localhost, use your PC's LAN IP instead.
// if (!HOST || HOST === "localhost" || HOST === "127.0.0.1") {
//   HOST = "192.168.40.14"; // 👈 your PC IP on the network
// }

// const API_URL = `http://${HOST}:5000`;
// export const API_BASE_URL = API_URL;

const API_URL =
  import.meta.env.VITE_API_BASE_URL || "http://192.168.40.14:5000";

export const API_BASE_URL = API_URL;

// -------------------- GETS --------------------

export async function getAllItems() {
  const res = await fetch(`${API_URL}/api/items`);
  if (!res.ok) throw new Error("Failed to fetch items");
  return res.json();
}

export async function getItemById(itemId) {
  const res = await fetch(`${API_URL}/api/items/${encodeURIComponent(itemId)}`);
  if (!res.ok) throw new Error("Item not found");
  return res.json();
}

export async function getItemHistory(itemId) {
  const res = await fetch(
    `${API_URL}/api/items/${encodeURIComponent(itemId)}/history`
  );
  const text = await res.text();
  if (!res.ok) {
    try {
      const err = JSON.parse(text);
      throw new Error(err.error || "History fetch failed");
    } catch {
      throw new Error(text || "History fetch failed");
    }
  }
  return JSON.parse(text);
}

// -------------------- CREATE / UPDATE --------------------

export async function createItem(payload) {
  const res = await fetch(`${API_URL}/api/items/new`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  if (!res.ok) {
    try {
      const err = JSON.parse(text);
      throw new Error(err.error || "Create failed");
    } catch {
      throw new Error(text || "Create failed");
    }
  }
  return JSON.parse(text);
}

export async function updateItem(itemId, updates) {
  const res = await fetch(
    `${API_URL}/api/items/${encodeURIComponent(itemId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    }
  );
  const text = await res.text();
  if (!res.ok) {
    try {
      const err = JSON.parse(text);
      throw new Error(err.error || "Update failed");
    } catch {
      throw new Error(text || "Update failed");
    }
  }
  return JSON.parse(text);
}

// -------------------- SQL (read-only) --------------------

export async function queryItemsSql(sql) {
  const res = await fetch(`${API_URL}/api/items/sql`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ sql }),
  });
  const text = await res.text();
  if (!res.ok) {
    let msg = "SQL query failed";
    try {
      const err = JSON.parse(text);
      if (err.error) msg = err.error;
    } catch {
      msg = text || msg;
    }
    throw new Error(msg);
  }
  return JSON.parse(text);
}

// -------------------- EXCEL UPLOAD --------------------

export async function uploadItemsExcel({ file, mode, token }) {
  const form = new FormData();
  form.append("mode", mode);
  if (file) form.append("file", file);
  if (token) form.append("token", token);

  const res = await fetch(`${API_URL}/api/items/upload-excel`, {
    method: "POST",
    body: form,
  });

  const text = await res.text();
  if (!res.ok) {
    try {
      const err = JSON.parse(text);
      throw new Error(err.error || "Excel upload failed");
    } catch {
      throw new Error(text || "Excel upload failed");
    }
  }
  return JSON.parse(text);
}

// -------------------- DELETE (admin only) --------------------

export async function deleteItem(itemId, adminKey) {
  const res = await fetch(`${API_URL}/api/items/${encodeURIComponent(itemId)}`, {
    method: "DELETE",
    headers: { "X-ADMIN-KEY": adminKey || "" },
  });

  const text = await res.text();
  if (!res.ok) {
    try {
      const err = JSON.parse(text);
      throw new Error(err.error || "Delete failed");
    } catch {
      throw new Error(text || "Delete failed");
    }
  }
  return JSON.parse(text);
}

export async function bulkDeleteItems(itemIds, adminKey) {
  const res = await fetch(`${API_URL}/api/items/bulk-delete`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-ADMIN-KEY": adminKey || "",
    },
    body: JSON.stringify({ item_ids: itemIds }),
  });

  const text = await res.text();
  if (!res.ok) {
    try {
      const err = JSON.parse(text);
      throw new Error(err.error || "Bulk delete failed");
    } catch {
      throw new Error(text || "Bulk delete failed");
    }
  }
  return JSON.parse(text);
}
