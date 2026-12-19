import "./PartnerStatusLegend.css";

const legendItems = [
  {
    color: "#d4edda",
    border: "#78b88a",
    label: "Active subscription",
    description: "Paid up and eligible to receive packages.",
  },
  {
    color: "#fff6bf",
    border: "#d8b84c",
    label: "Trial or renewal needed",
    description:
      "Trial customers can receive one free delivery; expired subscriptions need payment to resume.",
  },
  {
    color: "#ffd9d9",
    border: "#d98a8a",
    label: "Payment required",
    description: "Not eligible for deliveries until payment is made.",
  },
];

const PartnerStatusLegend = () => {
  return (
    <section
      className="partner-status-legend"
      aria-label="Customer payment status legend"
      style={{
        background: "#fff",
        border: "1px solid rgba(0, 0, 0, 0.08)",
        borderRadius: 8,
        padding: "8px 10px",
        marginBottom: 8,
      }}
    >
      <div
        style={{
          fontSize: 11,
          color: "#8a6a00",
          letterSpacing: 0.6,
          textTransform: "uppercase",
          marginBottom: 6,
          fontWeight: 700,
        }}
      >
        Payment status key
      </div>
      <div className="partner-status-legend__table-wrap">
        <table
          className="partner-status-legend__table"
          style={{
            width: "100%",
            borderCollapse: "collapse",
            fontSize: 11,
            textAlign: "left",
          }}
        >
          <thead>
            <tr style={{ color: "#667085", background: "#f8fafc" }}>
              <th
                scope="col"
                style={{
                  width: "40%",
                  padding: "4px 7px",
                  fontSize: 9,
                  letterSpacing: 0.5,
                  textTransform: "uppercase",
                }}
              >
                Status
              </th>
              <th
                scope="col"
                style={{
                  padding: "4px 7px",
                  fontSize: 9,
                  letterSpacing: 0.5,
                  textTransform: "uppercase",
                }}
              >
                Meaning
              </th>
            </tr>
          </thead>
          <tbody>
            {legendItems.map((item) => (
              <tr key={item.label}>
                <th
                  scope="row"
                  className="partner-status-legend__status"
                  style={{
                    padding: "5px 7px",
                    borderTop: "1px solid rgba(23,32,51,.08)",
                    borderLeft: `4px solid ${item.border}`,
                    color: "#222",
                    fontSize: 11,
                    fontWeight: 700,
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      display: "inline-block",
                      width: 8,
                      height: 8,
                      marginRight: 6,
                      borderRadius: "50%",
                      background: item.border,
                    }}
                  />
                  {item.label}
                </th>
                <td
                  className="partner-status-legend__meaning"
                  style={{
                    padding: "5px 7px",
                    borderTop: "1px solid rgba(23,32,51,.08)",
                    color: "#667085",
                    lineHeight: 1.35,
                  }}
                >
                  {item.description}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default PartnerStatusLegend;
