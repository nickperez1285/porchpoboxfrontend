import React, { useState } from "react";

const legendItems = [
  {
    color: "#d4edda",
    border: "#78b88a",
    label: "Active subscription",
    description: "Green — customer is paid up and can receive packages.",
  },
  {
    color: "#fff6bf",
    border: "#d8b84c",
    label: "Trial or renewal needed",
    description: "Yellow — trial customers can receive 1 free delivery; expired subscriptions need payment to resume.",
  },
  {
    color: "#ffd9d9",
    border: "#d98a8a",
    label: "Payment required",
    description: "Red — customer is not currently eligible for deliveries until payment is made.",
  },
];

const PartnerStatusLegend = () => {
  const [openStatus, setOpenStatus] = useState(null);

  return (
    <section
      aria-label="Customer payment status legend"
      style={{
        background: "#fff",
        border: "1px solid rgba(0, 0, 0, 0.08)",
        borderRadius: 14,
        padding: "14px 16px",
        marginBottom: 12,
      }}
    >
      <div
        style={{
          fontSize: 12,
          color: "#8a6a00",
          letterSpacing: 0.8,
          textTransform: "uppercase",
          marginBottom: 10,
          fontWeight: 700,
        }}
      >
        Customer Status — Tap a status for details
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 190px), 1fr))",
          gap: 9,
        }}
      >
        {legendItems.map((item, index) => {
          const isOpen = openStatus === index;
          const popupId = `partner-status-description-${index}`;

          return (
            <div key={item.label} style={{ position: "relative", minWidth: 0 }}>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={popupId}
                onClick={() => setOpenStatus(isOpen ? null : index)}
                style={{
                  width: "100%",
                  minHeight: 46,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 9,
                  padding: "10px 12px",
                  borderRadius: 10,
                  background: item.color,
                  border: `1px solid ${item.border}`,
                  color: "#222",
                  textAlign: "left",
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0 }}>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 12,
                      height: 12,
                      borderRadius: 999,
                      background: item.border,
                      border: "2px solid rgba(0, 0, 0, 0.18)",
                      flexShrink: 0,
                    }}
                  />
                  <span>{item.label}</span>
                </span>
                <span aria-hidden="true" style={{ fontSize: 16, lineHeight: 1, flexShrink: 0 }}>
                  {isOpen ? "−" : "ⓘ"}
                </span>
              </button>

              {isOpen && (
                <div
                  id={popupId}
                  role="dialog"
                  aria-label={`${item.label} details`}
                  style={{
                    position: "absolute",
                    zIndex: 20,
                    top: "calc(100% + 7px)",
                    left: 0,
                    right: 0,
                    padding: 13,
                    borderRadius: 11,
                    background: "#172033",
                    color: "#fff",
                    boxShadow: "0 8px 24px rgba(16,24,40,.22)",
                    fontSize: 12,
                    lineHeight: 1.55,
                  }}
                >
                  <div style={{ fontWeight: 700, marginBottom: 4 }}>{item.label}</div>
                  <div>{item.description}</div>
                  <button
                    type="button"
                    onClick={() => setOpenStatus(null)}
                    style={{
                      marginTop: 9,
                      padding: "5px 9px",
                      border: "1px solid rgba(255,255,255,.35)",
                      borderRadius: 7,
                      background: "transparent",
                      color: "#fff",
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Close
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};

export default PartnerStatusLegend;
