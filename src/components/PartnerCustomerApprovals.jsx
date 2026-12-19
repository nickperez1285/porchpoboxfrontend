import React, { useCallback, useEffect, useState } from "react";
import { apiGet, apiPost } from "../utils/apiClient";

const statusLabel = {
  pending: "Awaiting acceptance",
  accepted: "Current customer",
};

const PartnerCustomerApprovals = () => {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState("");

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiGet("/api/notifications/partner-customers");
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Unable to load your customers.");
      }
      setCustomers(Array.isArray(result) ? result : []);
    } catch (loadError) {
      console.error("Unable to load partner customers:", loadError);
      setError(loadError.message || "Unable to load your customers.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const decide = async (customerId, decision) => {
    setUpdatingId(customerId);
    setError("");
    try {
      const response = await apiPost(
        `/api/notifications/partner-customers/${customerId}/decision`,
        { decision },
      );
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Unable to update this customer.");
      }
      setCustomers((current) =>
        decision === "reject"
          ? current.filter((customer) => customer.id !== customerId)
          : current.map((customer) =>
              customer.id === customerId
                ? { ...customer, status: "accepted" }
                : customer,
            ),
      );
    } catch (updateError) {
      console.error("Unable to update partner customer:", updateError);
      setError(updateError.message || "Unable to update this customer.");
    } finally {
      setUpdatingId("");
    }
  };

  return (
    <div>
      <div style={{ padding: "16px 18px", borderBottom: "1px solid #e8edf4" }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>Customer Requests</h2>
        <p style={{ margin: "5px 0 0", color: "#667085", fontSize: 13 }}>
          Review customers awaiting approval and see your current customers.
        </p>
      </div>

      {error && (
        <p role="alert" style={{ margin: 16, color: "#b42318", fontSize: 13 }}>
          {error}
        </p>
      )}
      {loading ? (
        <p style={{ margin: 18, color: "#667085", fontSize: 13 }}>
          Loading customers...
        </p>
      ) : customers.length === 0 ? (
        <p style={{ margin: 18, color: "#667085", fontSize: 13 }}>
          No customer requests or current customers yet.
        </p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ background: "#f8fafc", color: "#667085" }}>
                <th style={headerStyle}>Customer</th>
                <th style={headerStyle}>Contact</th>
                <th style={headerStyle}>Status</th>
                <th style={{ ...headerStyle, textAlign: "right" }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((customer) => (
                <tr key={customer.id}>
                  <td style={cellStyle}>{customer.name || "Unnamed customer"}</td>
                  <td style={cellStyle}>
                    <div>{customer.email || "—"}</div>
                    {customer.phoneNumber && (
                      <div style={{ color: "#667085", fontSize: 12 }}>
                        {customer.phoneNumber}
                      </div>
                    )}
                  </td>
                  <td style={cellStyle}>
                    <span
                      style={{
                        display: "inline-block",
                        padding: "3px 8px",
                        borderRadius: 999,
                        background:
                          customer.status === "pending" ? "#fff3cd" : "#e6f4ea",
                        color:
                          customer.status === "pending" ? "#856404" : "#1a7f37",
                        fontSize: 12,
                        fontWeight: 700,
                      }}
                    >
                      {statusLabel[customer.status] || "Current customer"}
                    </span>
                  </td>
                  <td style={{ ...cellStyle, textAlign: "right" }}>
                    {customer.status === "pending" ? (
                      <div
                        style={{
                          display: "inline-flex",
                          flexWrap: "wrap",
                          justifyContent: "flex-end",
                          gap: 8,
                        }}
                      >
                        <button
                          type="button"
                          disabled={updatingId === customer.id}
                          onClick={() => decide(customer.id, "accept")}
                          style={{ ...buttonStyle, background: "#1a7f37", color: "#fff" }}
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          disabled={updatingId === customer.id}
                          onClick={() => decide(customer.id, "reject")}
                          style={{ ...buttonStyle, color: "#b42318" }}
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span style={{ color: "#667085", fontSize: 12 }}>Approved</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

const headerStyle = {
  padding: "9px 12px",
  borderBottom: "1px solid #e8edf4",
  textAlign: "left",
  fontSize: 11,
  letterSpacing: 0.4,
  textTransform: "uppercase",
};

const cellStyle = {
  padding: "12px",
  borderBottom: "1px solid #eef1f5",
  fontSize: 13,
};

const buttonStyle = {
  minHeight: 34,
  padding: "0 11px",
  border: "1px solid #d0d5dd",
  borderRadius: 8,
  background: "#fff",
  cursor: "pointer",
  fontWeight: 700,
};

export default PartnerCustomerApprovals;
