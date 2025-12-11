// src/components/HarvestCapture.jsx
import React, { useEffect, useRef, useState } from "react";
import { addPhotosForItem, getHarvestForItem } from "../harvestStore";

export default function HarvestCapture({ itemId, onDone }) {
  const videoRef = useRef(null);
  const [stream, setStream] = useState(null);
  const [sessionPhotos, setSessionPhotos] = useState([]);
  const [error, setError] = useState("");
  const [existingCount, setExistingCount] = useState(0);
  const [saving, setSaving] = useState(false);

  // "environment" = back camera, "user" = front camera
  const [cameraFacing, setCameraFacing] = useState("environment");
  const [switchingCamera, setSwitchingCamera] = useState(false);

  // Stop whatever stream is currently running
  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
    }
  };

  // Start camera with desired facing mode
  const startCamera = async (facing) => {
    setError("");
    setSwitchingCamera(true);

    // Stop the old stream first
    stopCamera();

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError("Camera not supported in this browser.");
        setSwitchingCamera(false);
        return;
      }

      // Prefer back camera when facing === "environment"
      let constraints;
      if (facing === "environment") {
        constraints = {
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280},
            height: { ideal: 720},
          },
        };
      } else {
        constraints = {
          video: {
            facingMode: "user",
            width: { ideal: 1280},
            height: { ideal: 720},
          },
        };
      }

      let s;
      try {
        s = await navigator.mediaDevices.getUserMedia(constraints);
      } catch (e) {
        console.warn(
          "Failed with facingMode constraints, falling back to default camera",
          e
        );
        // Fallback: let browser pick any camera
        s = await navigator.mediaDevices.getUserMedia({ video: true });
      }

      if (videoRef.current) {
        videoRef.current.srcObject = s;
      }
      setStream(s);
    } catch (e) {
      console.error(e);
      setError(e.message || "Failed to access camera.");
    } finally {
      setSwitchingCamera(false);
    }
  };

  // On mount / when itemId or cameraFacing changes: start the camera
  useEffect(() => {
    // Load how many photos already stored for this item
    const existing = getHarvestForItem(itemId);
    setExistingCount((existing.photos || []).length);

    startCamera(cameraFacing);

    return () => {
      // on unmount or re-run, stop the stream
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId, cameraFacing]);

  const capturePhoto = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
    setSessionPhotos((prev) => [...prev, dataUrl]);
  };

  const handleDone = async () => {
    if (saving) return;
    setSaving(true);

    try {
      if (sessionPhotos.length > 0) {
        await addPhotosForItem(itemId, sessionPhotos);
      }
    } catch (e) {
      console.error(e);
      alert("Failed to save harvest photos.");
    } finally {
      setSaving(false);
    }

    stopCamera();
    if (onDone) onDone();
  };

  const handleCancel = () => {
    stopCamera();
    if (onDone) onDone();
  };

  const toggleCamera = () => {
    setCameraFacing((prev) => (prev === "environment" ? "user" : "environment"));
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.65)",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        zIndex: 9999,
        padding: 16,
      }}
    >
      <div
        style={{
          background: "white",
          borderRadius: 10,
          padding: 12,
          maxWidth: 480,
          width: "100%",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 8,
          }}
        >
          <h3 style={{ margin: 0 }}>Harvest photos for {itemId}</h3>

          <button
            type="button"
            onClick={toggleCamera}
            disabled={switchingCamera}
            style={{
              padding: "0.25rem 0.5rem",
              borderRadius: 6,
              border: "1px solid #007bff",
              backgroundColor: "#e7f1ff",
              cursor: switchingCamera ? "default" : "pointer",
              fontSize: "0.75rem",
              whiteSpace: "nowrap",
            }}
          >
            {switchingCamera
              ? "Switching..."
              : cameraFacing === "environment"
              ? "Use Front Camera"
              : "Use Back Camera"}
          </button>
        </div>

        {error && (
          <p style={{ color: "red", fontSize: "0.9rem" }}>Camera error: {error}</p>
        )}

        <video
          ref={videoRef}
          autoPlay
          playsInline
          style={{
            width: "100%",
            borderRadius: 8,
            background: "#000",
          }}
        />

        <p style={{ fontSize: "0.85rem", marginTop: 8 }}>
          Already stored for this vine: <strong>{existingCount}</strong> photo
          {existingCount === 1 ? "" : "s"}
          <br />
          In this session: <strong>{sessionPhotos.length}</strong> photo
          {sessionPhotos.length === 1 ? "" : "s"}
        </p>

        <div
          style={{
            display: "flex",
            gap: 8,
            marginTop: 10,
            justifyContent: "space-between",
          }}
        >
          <button
            onClick={capturePhoto}
            style={{
              flex: 1,
              padding: "0.5rem",
              borderRadius: 6,
              border: "none",
              backgroundColor: "#007bff",
              color: "white",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Take Photo
          </button>

          <button
            onClick={handleDone}
            disabled={saving}
            style={{
              flex: 1,
              padding: "0.5rem",
              borderRadius: 6,
              border: "none",
              backgroundColor: saving ? "#6c757d" : "#28a745",
              color: "white",
              fontWeight: 600,
              cursor: saving ? "default" : "pointer",
            }}
          >
            {saving ? "Saving..." : "Done"}
          </button>
        </div>

        <button
          onClick={handleCancel}
          style={{
            marginTop: 8,
            width: "100%",
            padding: "0.35rem",
            borderRadius: 6,
            border: "1px solid #ccc",
            backgroundColor: "#f8f9fa",
            cursor: "pointer",
            fontSize: "0.85rem",
          }}
        >
          Cancel (don&apos;t save)
        </button>
      </div>
    </div>
  );
}
