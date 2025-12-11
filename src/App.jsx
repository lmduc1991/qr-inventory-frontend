// src/App.jsx
import { useEffect, useState } from "react";
import { NavLink, Routes, Route } from "react-router-dom";
import ScanPage from "./pages/ScanPage";
import ItemsPage from "./pages/ItemsPage";
import BulkScanPage from "./pages/BulkScanPage";
import ItemHistoryPage from "./pages/ItemHistoryPage";
import "./App.css";
import { API_BASE_URL } from "./api";  

/** Floating "scroll to top" button */
function ScrollTopButton() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const handler = () => {
      setShow(window.scrollY > 300);
    };
    window.addEventListener("scroll", handler);
    return () => window.removeEventListener("scroll", handler);
  }, []);

  if (!show) return null;

  return (
    <button
      type="button"
      className="floating-top-btn"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
    >
      ↑ Top
    </button>
  );
}

function App() {
  // "Online" means: can reach the backend API (not just general internet)
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let intervalId;

    const checkBackend = async () => {
      // If the browser itself reports offline, don’t even try the server
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        if (!cancelled) setIsOnline(false);
        return;
      }

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3000); // 3s timeout

        const res = await fetch(`${API_BASE_URL}/api/health`, {
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!cancelled) {
          setIsOnline(res.ok);
        }
      } catch {
        if (!cancelled) {
          setIsOnline(false);
        }
      }
    };

    // Run immediately on mount
    checkBackend();
    // Then poll every 5 seconds
    intervalId = setInterval(checkBackend, 5000);

    return () => {
      cancelled = true;
      if (intervalId) clearInterval(intervalId);
    };
  }, []);


  return (
    <div className="app-layout">
      <header className="app-header">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
          }}
        >
          <div className="app-title">QR Inventory</div>
          <span
            className={`app-status ${isOnline ? "online" : "offline"}`}
          >
            {isOnline ? "Online" : "Offline"}
          </span>
        </div>

        <nav className="app-tabs">
          <NavLink
            to="/scan"
            className={({ isActive }) =>
              "tab-link" + (isActive ? " tab-link-active" : "")
            }
          >
            Scan
          </NavLink>
          <NavLink
            to="/items"
            className={({ isActive }) =>
              "tab-link" + (isActive ? " tab-link-active" : "")
            }
          >
            Items
          </NavLink>
          <NavLink
            to="/bulk"
            className={({ isActive }) =>
              "tab-link" + (isActive ? " tab-link-active" : "")
            }
          >
            Bulk Scan
          </NavLink>
        </nav>
      </header>

      <main className="app-main">
        <Routes>
          <Route path="/" element={<ScanPage isOnline={isOnline} />} />
          <Route path="/scan" element={<ScanPage isOnline={isOnline} />} />
          <Route path="/items" element={<ItemsPage isOnline={isOnline} />} />
          <Route path="/bulk" element={<BulkScanPage isOnline={isOnline} />} />
          <Route
            path="/items/:itemId/history"
            element={<ItemHistoryPage isOnline={isOnline} />}
          />
        </Routes>
      </main>

      <ScrollTopButton />
    </div>
  );
}

export default App;
