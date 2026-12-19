import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { signOut } from "firebase/auth";
import {
  collection,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, db } from "../firebase";
import "./PartnerProfile.css";

const PAYOUT_RATE = 20;

const PartnerProfile = ({ user, partnerProfile }) => {
  const navigate = useNavigate();
  const [prefCount, setPrefCount] = useState(null);
  const [prefUsers, setPrefUsers] = useState([]);
  const [monthlyCount, setMonthlyCount] = useState(null);
  const [showPrefUsers, setShowPrefUsers] = useState(false);
  const [showPaymentPicker, setShowPaymentPicker] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState(
    partnerProfile.prefPaymentMethod || "",
  );
  const [paymentHandle, setPaymentHandle] = useState(
    partnerProfile.prefPaymentHandle || "",
  );
  const [savingPayment, setSavingPayment] = useState(false);
  const [payouts, setPayouts] = useState([]);
  const [payoutsLoading, setPayoutsLoading] = useState(true);

  const PAYMENT_OPTIONS = [
    {
      value: "paypal",
      label: "PayPal",
      symbol: "🅿",
      color: "#003087",
      bg: "#e8f0fb",
      hasHandle: true,
      handleLabel: "PayPal email or @handle",
    },
    {
      value: "googlepay",
      label: "Google Pay",
      symbol: "G",
      color: "#4285F4",
      bg: "#e8f0fe",
      hasHandle: false,
    },
    {
      value: "check",
      label: "Check",
      symbol: "✉",
      color: "#555",
      bg: "#f0f0f0",
      hasHandle: false,
    },
  ];

  const savePayment = async () => {
    setSavingPayment(true);
    try {
      const opt = PAYMENT_OPTIONS.find((o) => o.value === selectedMethod);
      await updateDoc(doc(db, "partners", partnerProfile.id), {
        prefPaymentMethod: selectedMethod,
        prefPaymentHandle: opt?.hasHandle ? paymentHandle : "",
      });
      setShowPaymentPicker(false);
    } catch (err) {
      console.error("Error saving payment method:", err);
    } finally {
      setSavingPayment(false);
    }
  };

  useEffect(() => {
    const loadPayouts = async () => {
      try {
        const snap = await getDocs(
          collection(db, "partners", partnerProfile.id, "payouts"),
        );
        const sorted = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort(
            (a, b) =>
              (b.createdAt?.toDate?.() || 0) - (a.createdAt?.toDate?.() || 0),
          );
        setPayouts(sorted);
      } catch (err) {
        console.error("Error loading payouts:", err);
      } finally {
        setPayoutsLoading(false);
      }
    };
    loadPayouts();
  }, [partnerProfile.id]);

  useEffect(() => {
    const load = async () => {
      try {
        const snap = await getDocs(
          query(
            collection(db, "users"),
            where("prefLocation.id", "==", partnerProfile.id),
          ),
        );
        const allUsers = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        // Total active subscribers at this location
        const activeUsers = allUsers.filter((u) => u.status === "active");
        setPrefCount(activeUsers.length);
        setPrefUsers(activeUsers);
        // Monthly subscribers — subscribed this calendar month
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const monthly = activeUsers.filter((u) => {
          const subDate = u.subscribedAt?.toDate
            ? u.subscribedAt.toDate()
            : u.subscribedAt
              ? new Date(u.subscribedAt)
              : null;
          return subDate && subDate >= startOfMonth;
        });
        setMonthlyCount(monthly.length);
      } catch (err) {
        console.error("Error loading preferred count:", err);
        setPrefCount(0);
      }
    };
    load();
  }, [partnerProfile.id]);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigate("/partner");
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

  return (
    <div className="partner-profile-container">
      <div className="partner-hero">
        <div className="partner-hero__content">
          <div>
            <p className="partner-hero-eyebrow"> Profile</p>
            <h2 className="partner-hero-title">
              {partnerProfile.businessName || "Partner Account"}
            </h2>
            <p className="partner-hero-subtitle">
              Manage your location details and account contact information.
            </p>
          </div>
        </div>
      </div>

      <div className="partner-grid">
        <div className="partner-card partner-profile-details-card">
          <div className="partner-card__header">
            <h3 style={{ margin: 0 }}>Business &amp; Location</h3>
            <Link
              className="partner-edit-link"
              to="/partner/profile/edit"
              aria-label="Edit business and location details"
            >
              Edit Details
            </Link>
          </div>
          <div className="partner-profile-details-grid">
            <section className="partner-profile-details-section">
              <h4 className="partner-profile-details-title">
                Partner Information
              </h4>
              <div className="partner-info-group">
                <div className="partner-info-label">Location Listing Name</div>
                <div className="partner-info-value">
                  {partnerProfile.businessName || "Not provided"}
                </div>
              </div>
              <div className="partner-info-group">
                <div className="partner-info-label">Partner Contact</div>
                <div className="partner-info-value">
                  {[partnerProfile.firstName, partnerProfile.lastName]
                    .filter(Boolean)
                    .join(" ") || "Not provided"}
                </div>
              </div>
              <div className="partner-info-group">
                <div className="partner-info-label">Phone</div>
                <div className="partner-info-value">
                  {partnerProfile.phoneNumber || "Not provided"}
                </div>
              </div>
              <div className="partner-info-group">
                <div className="partner-info-label">Contact Email</div>
                <div className="partner-info-value">
                  {user.email || partnerProfile.email || "Not available"}
                </div>
              </div>
            </section>
            <section className="partner-profile-details-section">
              <h4 className="partner-profile-details-title">Location</h4>
              <div className="partner-info-group">
                <div className="partner-info-label">Street Address</div>
                <div className="partner-info-value">
                  {partnerProfile.streetAddress || "Not provided"}
                </div>
              </div>
              <div className="partner-info-group">
                <div className="partner-info-label">City</div>
                <div className="partner-info-value">
                  {partnerProfile.city || "Not provided"}
                </div>
              </div>
              <div className="partner-profile-location-meta">
                <div className="partner-info-group">
                  <div className="partner-info-label">State</div>
                  <div className="partner-info-value">
                    {partnerProfile.state || "Not provided"}
                  </div>
                </div>
                <div className="partner-info-group">
                  <div className="partner-info-label">ZIP Code</div>
                  <div className="partner-info-value">
                    {partnerProfile.zipCode || "Not provided"}
                  </div>
                </div>
              </div>
              <div className="partner-info-group">
                <div className="partner-info-label">Hours</div>
                <div className="partner-info-value">
                  {partnerProfile.storeHours || "Not provided"}
                </div>
              </div>
            </section>
          </div>
        </div>

        <div
          className="partner-card"
          style={{ cursor: prefCount > 0 ? "pointer" : "default" }}
          onClick={() => prefCount > 0 && setShowPrefUsers(!showPrefUsers)}
        >
          <div className="partner-card__header">
            <h3 style={{ margin: 0 }}>Monthly Subscribers</h3>
            {prefCount > 0 && (
              <span style={{ fontSize: 13, color: "#1557d6" }}>
                {showPrefUsers ? "Hide ▲" : "View ▼"}
              </span>
            )}
          </div>
          <div className="subscriber-stats-grid">
            <div className="stat-box stat-box-gold">
              <div className="stat-label">Total Active</div>
              <div className="stat-value">
                {prefCount === null ? "—" : prefCount}
              </div>
              <div className="stat-hint">
                active subscriber{prefCount !== 1 ? "s" : ""} at your location
              </div>
            </div>
            <div className="stat-box stat-box-green">
              <div className="stat-label">This Month</div>
              <div className="stat-value">
                {monthlyCount === null ? "—" : monthlyCount}
              </div>
              <div className="stat-hint">
                new subscriber{monthlyCount !== 1 ? "s" : ""} in{" "}
                {new Date().toLocaleString("default", { month: "long" })}
              </div>
            </div>
          </div>
          {showPrefUsers && prefUsers.length > 0 && (
            <ul className="subscriber-list">
              {prefUsers.map((u) => (
                <li key={u.id} className="subscriber-item">
                  <span style={{ fontWeight: 600 }}>
                    {u.name || "Unnamed user"}
                  </span>
                  {u.email && (
                    <span style={{ fontSize: 13, color: "#666", marginTop: 2 }}>
                      {u.email}
                    </span>
                  )}
                  {u.phoneNumber && (
                    <span style={{ fontSize: 13, color: "#667085", marginTop: 1 }}>
                      {u.phoneNumber}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="partner-card">
          <div className="partner-card__header">
            <h3 style={{ margin: 0 }}>Preferred Payment</h3>
            <button
              type="button"
              onClick={() => setShowPaymentPicker(!showPaymentPicker)}
              style={{
                padding: "6px 14px",
                borderRadius: 8,
                border: "1px solid #ccc",
                background: "#f5f5f5",
                cursor: "pointer",
                fontSize: 13,
              }}
            >
              {showPaymentPicker ? "Cancel" : "Change"}
            </button>
          </div>

          {!showPaymentPicker ? (
            selectedMethod ? (
              (() => {
                const opt = PAYMENT_OPTIONS.find(
                  (o) => o.value === selectedMethod,
                );
                return (
                  <div className="payment-method-wrap">
                    <div
                      className="payment-pill"
                      style={{ background: opt?.bg, color: opt?.color }}
                    >
                      {opt?.symbol}
                    </div>
                    <div>
                      <div className="payment-method-name">{opt?.label}</div>
                      {opt?.hasHandle && paymentHandle && (
                        <div className="payment-method-handle">
                          {paymentHandle}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()
            ) : (
              <p style={{ color: "#667085", margin: 0 }}>
                No payment method set. Click Change to add one.
              </p>
            )
          ) : (
            <div>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  marginBottom: 16,
                }}
              >
                {PAYMENT_OPTIONS.map((opt) => (
                  <label
                    key={opt.value}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 14,
                      padding: "12px 14px",
                      borderRadius: 12,
                      border: `2px solid ${selectedMethod === opt.value ? opt.color : "#eee"}`,
                      background:
                        selectedMethod === opt.value ? opt.bg : "#fafafa",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={opt.value}
                      checked={selectedMethod === opt.value}
                      onChange={() => setSelectedMethod(opt.value)}
                    />
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 10,
                        background: opt.bg,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 20,
                        fontWeight: 700,
                        color: opt.color,
                      }}
                    >
                      {opt.symbol}
                    </div>
                    <span style={{ fontWeight: 600 }}>{opt.label}</span>
                  </label>
                ))}
              </div>
              {PAYMENT_OPTIONS.find((o) => o.value === selectedMethod)
                ?.hasHandle && (
                <div style={{ marginBottom: 14 }}>
                  <div
                    style={{
                      fontSize: 12,
                      color: "#666",
                      textTransform: "uppercase",
                      letterSpacing: 0.8,
                      marginBottom: 6,
                    }}
                  >
                    {
                      PAYMENT_OPTIONS.find((o) => o.value === selectedMethod)
                        ?.handleLabel
                    }
                  </div>
                  <input
                    type="text"
                    value={paymentHandle}
                    onChange={(e) => setPaymentHandle(e.target.value)}
                    placeholder="e.g. yourname@email.com"
                    style={{
                      width: "100%",
                      padding: "8px 10px",
                      borderRadius: 8,
                      border: "1px solid #ccc",
                      fontSize: 15,
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              )}
              <button
                type="button"
                onClick={savePayment}
                disabled={!selectedMethod || savingPayment}
                style={{
                  padding: "10px 20px",
                  borderRadius: 10,
                  border: "none",
                  background: selectedMethod ? "#121212" : "#ccc",
                  color: "#fff",
                  fontWeight: 600,
                  cursor: selectedMethod ? "pointer" : "not-allowed",
                }}
              >
                {savingPayment ? "Saving..." : "Save"}
              </button>
            </div>
          )}
        </div>

        {/* Payout Tracking */}
        {(() => {
          const currentMonthEarnings = (prefCount || 0) * PAYOUT_RATE;
          const totalPaid = payouts
            .filter((p) => p.status === "paid")
            .reduce((s, p) => s + (p.amount || 0), 0);
          return (
            <div className="partner-card">
              <h3 style={{ marginTop: 0, marginBottom: 16 }}>
                <span aria-hidden="true">💰</span> Payout Tracking
              </h3>
              <div className="stat-grid">
                <div className="stat-box stat-box-green">
                  <div className="stat-label">This Month</div>
                  <div className="stat-value">${currentMonthEarnings}</div>
                  <div className="stat-hint">
                    {prefCount || 0} subscribers × ${PAYOUT_RATE}
                  </div>
                </div>
                <div className="stat-box stat-box-gold">
                  <div className="stat-label">Total Paid</div>
                  <div className="stat-value">${totalPaid}</div>
                  <div className="stat-hint">all time</div>
                </div>
              </div>
              {!payoutsLoading && payouts.length > 0 && (
                <div>
                  <div
                    className="partner-info-label"
                    style={{ marginBottom: 10 }}
                  >
                    Payout History
                  </div>
                  <div className="payout-list">
                    {payouts.map((p) => (
                      <div key={p.id} className="payout-row">
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 14 }}>
                            {p.month || "—"}
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              color: "#667085",
                              marginTop: 2,
                            }}
                          >
                            {p.subscriberCount} subscriber
                            {p.subscriberCount !== 1 ? "s" : ""}
                          </div>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <div className="payout-amount">${p.amount}</div>
                          <span
                            className={`payout-status ${p.status === "paid" ? "payout-status--paid" : "payout-status--pending"}`}
                          >
                            {p.status === "paid" ? "✓ Paid" : "Pending"}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {!payoutsLoading && payouts.length === 0 && (
                <p style={{ color: "#667085", fontSize: 13, margin: 0 }}>
                  No payout history yet. Payouts are processed monthly based on
                  your active subscriber count.
                </p>
              )}
            </div>
          );
        })()}

        <section className="partner-card partner-account-card">
          <div>
            <div className="partner-info-label">Account Type</div>
            <div className="partner-info-value">Approved Partner</div>
          </div>
          <div className="partner-account-actions">
            <Link
              className="partner-account-action partner-account-action--primary"
              to="/partner"
            >
              Partner Dashboard
            </Link>
            <button
              className="partner-account-action partner-account-action--logout"
              type="button"
              onClick={handleLogout}
            >
              Logout
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};

export default PartnerProfile;
