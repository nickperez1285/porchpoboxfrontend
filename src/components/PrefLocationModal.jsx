import React, { lazy, Suspense, useEffect, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../firebase";
import { apiPost } from "../utils/apiClient";
import { getApiUrl } from "../config/api";

const ApproximatePartnerMap = lazy(() => import("./ApproximatePartnerMap"));

const PrefLocationModal = ({ onDone, required = false }) => {
  const [partners, setPartners] = useState([]);
  const [selected, setSelected] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [saveError, setSaveError] = useState("");
  const [mapLocations, setMapLocations] = useState([]);

  useEffect(() => {
    const load = async () => {
      try {
        const snap = await getDocs(
          query(collection(db, "partners"), where("approved", "==", true))
        );
        setPartners(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (err) {
        console.error("Error loading partners:", err);
        setLoadError("Failed to load partner locations. Please try again.");
      }
    };
    load();
  }, []);

  useEffect(() => {
    let cancelled = false;
    const geocodePartners = async () => {
      const results = [];
      const seen = new Map();
      for (const partner of partners) {
        const area = [partner.city, partner.state]
          .filter(Boolean)
          .join(", ");
        if (!area) continue;
        try {
          let coords = seen.get(area);
          if (!coords) {
            const response = await fetch(
              `${getApiUrl("/api/geocode")}?q=${encodeURIComponent(area)}&limit=1`,
              { headers: { Accept: "application/json" } },
            );
            const payload = await response.json();
            if (!response.ok || !payload.results?.[0]) continue;
            coords = {
              lat: Number(payload.results[0].lat),
              lng: Number(payload.results[0].lon),
            };
            if (!Number.isFinite(coords.lat) || !Number.isFinite(coords.lng)) {
              continue;
            }
            seen.set(area, coords);
          }
          results.push({
            id: partner.id,
            businessName: partner.businessName || "Partner location",
            city: partner.city || "",
            state: partner.state || "",
            ...coords,
          });
        } catch (error) {
          console.error("Unable to locate partner city:", error);
        }
      }
      if (!cancelled) setMapLocations(results);
    };

    if (partners.length) geocodePartners();
    return () => {
      cancelled = true;
    };
  }, [partners]);

  const handleSave = async () => {
    if (!selected) return;
    setSaving(true);
    setSaveError("");
    try {
      const response = await apiPost("/api/notifications/preferred-location", {
        partnerId: selected,
      });
      const result = await response.json();
      if (!response.ok) {
        const lockedDate = result.lockedUntil
          ? new Date(result.lockedUntil)
          : null;
        const lockMessage =
          lockedDate && !Number.isNaN(lockedDate.getTime())
            ? ` You can change it after ${lockedDate.toLocaleDateString()}.`
            : "";
        throw new Error(
          `${result.message || "Unable to update preferred location."}${lockMessage}`,
        );
      }
      onDone(result.prefLocation);
    } catch (err) {
      console.error("Error saving preferred location:", err);
      setSaveError(
        err.message || "Unable to update preferred location. Please try again.",
      );
      setSaving(false);
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.6)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
        padding: 20,
      }}
    >
      <div
        style={{
          background: "#fff",
          borderRadius: 20,
          padding: "32px 28px",
          maxWidth: 480,
          width: "100%",
          boxShadow: "0 20px 60px rgba(0,0,0,0.2)",
        }}
      >
        <div style={{ fontSize: 12, color: "#8a6a00", letterSpacing: 1, textTransform: "uppercase", marginBottom: 8 }}>
          Welcome to Porch P.O. Box
        </div>
        <h2 style={{ margin: "0 0 10px" }}>Choose Your Preferred Location</h2>
        <p style={{ color: "#555", lineHeight: 1.6, marginBottom: 24 }}>
          {required
            ? "Please select a partner location before subscribing. This is where your packages will be delivered."
            : "Choose where you'd like your packages delivered. You can change your preferred location as often as you like until your first package is checked in. Then, that partner is locked as your preferred location for 30 days."}
        </p>

        {loadError ? (
          <p style={{ color: "#c00", background: "#fff0f0", padding: 12, borderRadius: 8, marginBottom: 24 }}>{loadError}</p>
        ) : partners.length === 0 ? (
          <p style={{ color: "#667085" }}>Loading locations...</p>
        ) : (
          <>
            {mapLocations.length > 0 && (
              <div style={{ marginBottom: 14 }}>
                <div
                  style={{
                    marginBottom: 6,
                    color: "#667085",
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  Map shows approximate city areas, not partner addresses.
                </div>
                <Suspense fallback={<div style={{ height: 210 }}>Loading map...</div>}>
                  <ApproximatePartnerMap
                    locations={mapLocations}
                    selectedId={selected}
                  />
                </Suspense>
              </div>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 24, maxHeight: 280, overflowY: "auto" }}>
              {partners.map((partner) => (
                <label
                  key={partner.id}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 12,
                    padding: "12px 14px",
                    borderRadius: 12,
                    border: `2px solid ${selected === partner.id ? "#d4af37" : "#eee"}`,
                    background: selected === partner.id ? "#fffdf0" : "#fafafa",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="radio"
                    name="prefLocation"
                    value={partner.id}
                    checked={selected === partner.id}
                    onChange={() => {
                      setSelected(partner.id);
                      setSaveError("");
                    }}
                    style={{ marginTop: 3 }}
                  />
                  <div>
                    <div style={{ fontWeight: 600 }}>{partner.businessName}</div>
                    {partner.city && (
                      <div style={{ fontSize: 13, color: "#666", marginTop: 2 }}>
                        {[partner.city, partner.state].filter(Boolean).join(", ")}
                      </div>
                    )}
                    {partner.storeHours && (
                      <div style={{ fontSize: 12, color: "#667085", marginTop: 2 }}>{partner.storeHours}</div>
                    )}
                  </div>
                </label>
              ))}
            </div>
          </>
        )}

        {saveError && (
          <p
            role="alert"
            style={{
              color: "#b42318",
              background: "#fff0f0",
              padding: 12,
              borderRadius: 8,
              margin: "0 0 16px",
            }}
          >
            {saveError}
          </p>
        )}

        <div style={{ display: "flex", gap: 12, justifyContent: "flex-end" }}>
          {(!required || loadError) && (
            <button
              type="button"
              onClick={onDone}
              style={{ padding: "10px 18px", borderRadius: 10, border: "1px solid #ccc", background: "#fff", cursor: "pointer" }}
            >
              Skip for now
            </button>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={!selected || saving}
            style={{
              padding: "10px 20px",
              borderRadius: 10,
              border: "none",
              background: selected ? "#121212" : "#ccc",
              color: "#fff",
              cursor: selected ? "pointer" : "not-allowed",
              fontWeight: 600,
            }}
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default PrefLocationModal;
