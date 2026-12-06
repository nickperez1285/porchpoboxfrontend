import React from "react";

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
    description:
      "Yellow — trial customers can receive 1 free delivery; expired subscriptions need payment to resume.",
  },
  {
    color: "#ffd9d9",
    border: "#d98a8a",
    label: "Payment required",
    description:
      "Red — customer is not currently eligible for deliveries until payment is made.",
  },
];

const PartnerStatusLegend = () => {
  return (
    <section
      aria-label="Customer payment status legend"
      style={{
        background: "#fff",
        border: "1px solid rgba(0, 0, 0, 0.08)",
        borderRadius: 14,
        padding: "16px",
        marginBottom: 12,
      }}
    >
      <div
        style={{
          fontSize: 12,
          color: "#8a6a00",
          letterSpacing: 0.8,
          textTransform: "uppercase",
          marginBottom: 12,
          fontWeight: 700,
        }}
      >
        Customer Status — What the Colors Mean
      </div>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
          gap: 10,
        }}
      >
        {legendItems.map((item) => (
          <div
            key={item.label}
            style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
              padding: "11px 12px",
              borderRadius: 10,
              background: item.color,
              border: `1px solid ${item.border}`,
              minWidth: 0,
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: 12,
                height: 12,
                marginTop: 3,
                borderRadius: 999,
                background: item.border,
                border: "2px solid rgba(0, 0, 0, 0.18)",
                flexShrink: 0,
              }}
            />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: "#222" }}>
                {item.label}
              </div>
              <div
                style={{
                  marginTop: 3,
                  fontSize: 12,
                  lineHeight: 1.45,
                  color: "#444",
                }}
              >
                {item.description}
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

export default PartnerStatusLegend;
