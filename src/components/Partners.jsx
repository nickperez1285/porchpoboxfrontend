import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import CustomerList from "./CustomerList";
import PartnerCustomerApprovals from "./PartnerCustomerApprovals";
import { db } from "../firebase";
import "./Partners.css";

const getTimestampMillis = (timestamp) => {
  const date = timestamp?.toDate
    ? timestamp.toDate()
    : new Date(timestamp || 0);
  const milliseconds = date.getTime();
  return Number.isNaN(milliseconds) ? 0 : milliseconds;
};

const tourStorageKey = (partnerId) =>
  `porchpobox:partner-dashboard-tour-removed:${partnerId}`;
const tourSessionKey = (partnerId, loginKey) =>
  `porchpobox:partner-dashboard-tour-skipped:${partnerId}:${loginKey}`;
const instructionsStorageKey = (partnerId) =>
  `porchpobox:partner-dashboard-instructions-removed:${partnerId}`;

const dashboardTourSteps = [
  {
    target: "partner-dashboard-overview",
    title: "Your dashboard at a glance",
    text: "This area identifies your location and shows how many packages are currently waiting at your partner location.",
  },
  {
    target: "partner-dashboard-actions",
    title: "Quick actions",
    text: "Use Check In Packages when a delivery arrives. Activity Log and Partner Profile open your full history and location details.",
  },
  {
    target: "partner-dashboard-requests",
    title: "Customer requests",
    text: "Review customers awaiting acceptance. Accepting a request makes the shipping address available to that customer.",
  },
  {
    target: "partner-dashboard-packages",
    title: "Packages checked in",
    text: "See each customer waiting for pickup, watch for pickup requests and planned arrival times, then mark packages picked up.",
  },
  {
    target: "partner-dashboard-activity",
    title: "Recent activity",
    text: "This log summarizes recent check-ins, pickups, subscriptions, and payouts for your location.",
  },
];

const DashboardWalkthrough = ({ partnerId, loginKey }) => {
  const [active, setActive] = useState(
    () =>
      window.localStorage.getItem(tourStorageKey(partnerId)) !== "true" &&
      window.sessionStorage.getItem(tourSessionKey(partnerId, loginKey)) !==
        "true",
  );
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!active) return;
    const target = document.getElementById(dashboardTourSteps[step].target);
    target?.classList.add("partner-dashboard-tour__target");
    target?.scrollIntoView?.({ behavior: "smooth", block: "center" });
    return () => target?.classList.remove("partner-dashboard-tour__target");
  }, [active, step]);

  if (!active) return null;
  const current = dashboardTourSteps[step];
  const skip = () => {
    window.sessionStorage.setItem(tourSessionKey(partnerId, loginKey), "true");
    setActive(false);
  };
  const remove = () => {
    window.localStorage.setItem(tourStorageKey(partnerId), "true");
    setActive(false);
  };

  return (
    <div className="partner-dashboard-tour" role="dialog" aria-label="Partner dashboard walkthrough">
      <div className="partner-dashboard-tour__controls">
        <button type="button" className="partner-dashboard-tour__remove" onClick={remove}>
          Remove walkthrough
        </button>
        <button type="button" className="partner-dashboard-tour__skip" onClick={skip}>
          Skip
        </button>
      </div>
      <div className="partner-dashboard-tour__card" aria-live="polite">
        <div className="partner-dashboard-tour__step">
          Step {step + 1} of {dashboardTourSteps.length}
        </div>
        <h2>{current.title}</h2>
        <p>{current.text}</p>
        <div className="partner-dashboard-tour__actions">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((value) => Math.max(0, value - 1))}
          >
            Back
          </button>
          {step < dashboardTourSteps.length - 1 ? (
            <button type="button" onClick={() => setStep((value) => value + 1)}>
              Next
            </button>
          ) : (
            <button type="button" onClick={skip}>
              Finish
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const ActivityPanel = ({ partnerProfile }) => {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!partnerProfile?.id) return;
    setEntries([]);
    setLoading(true);
    setLoadError(false);
    let activityEntries = [];
    let payoutEntries = [];
    const unsubscribes = [];

    const merge = () => {
      const all = [...activityEntries, ...payoutEntries].sort((a, b) => {
        return (
          getTimestampMillis(b.timestamp) - getTimestampMillis(a.timestamp)
        );
      });
      setEntries(all.slice(0, 4));
      setLoading(false);
    };

    unsubscribes.push(
      onSnapshot(
        collection(db, "partners", partnerProfile.id, "activityLog"),
        (snap) => {
          activityEntries = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          merge();
        },
        (err) => {
          console.error("Error loading partner activity:", err);
          setLoadError(true);
          setLoading(false);
        },
      ),
    );

    unsubscribes.push(
      onSnapshot(
        query(
          collection(db, "partners", partnerProfile.id, "payouts"),
          orderBy("createdAt", "desc"),
        ),
        (snap) => {
          payoutEntries = snap.docs
            .filter((d) => d.data().status === "paid")
            .map((d) => ({
              id: `payout-${d.id}`,
              type: "payout-paid",
              timestamp: d.data().paidAt || d.data().createdAt,
              month: d.data().month,
              amount: d.data().amount,
              subscriberCount: d.data().subscriberCount,
            }));
          merge();
        },
        (err) => {
          console.error("Error loading partner payouts:", err);
          setLoadError(true);
          setLoading(false);
        },
      ),
    );

    return () => unsubscribes.forEach((u) => u());
  }, [partnerProfile?.id]);

  const fmt = (ts) => {
    if (!ts) return "—";
    const d = ts?.toDate ? ts.toDate() : new Date(ts);
    return (
      d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) +
      " " +
      d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })
    );
  };

  const typeStyle = (type) => {
    if (type === "check-in")
      return { bg: "#e6f4ea", color: "#1a7f37", label: "Check In" };
    if (type === "delivery")
      return { bg: "#fff3cd", color: "#856404", label: "Delivered" };
    if (type === "subscription")
      return { bg: "#e7f1ff", color: "#1557d6", label: "Subscribed" };
    if (type === "payout-paid")
      return { bg: "#d4edda", color: "#0f5132", label: "Payout Paid" };
    return { bg: "#f0f0f0", color: "#444", label: type };
  };

  const isPayout = (type) => type === "payout-paid";
  const isSubscription = (type) => type === "subscription";

  return (
    <div className="partner-dashboard__activity-panel">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "12px 16px",
          borderBottom: "1px solid #f0f0f0",
        }}
      >
        <div style={{ fontWeight: 700, fontSize: 15 }}>Activity Log</div>
        <Link
          to="/partner/activity-log"
          style={{ fontSize: 12, color: "#1557d6", fontWeight: 600 }}
        >
          View All →
        </Link>
      </div>

      {loading ? (
        <p style={{ padding: "16px 24px", color: "#667085", fontSize: 13 }}>
          Loading...
        </p>
      ) : entries.length === 0 ? (
        <p
          role={loadError ? "alert" : undefined}
          style={{ padding: "12px 16px", color: "#667085", fontSize: 13 }}
        >
          {loadError ? "Unable to load activity." : "No activity yet."}
        </p>
      ) : (
        <>
          {loadError && (
            <p
              role="alert"
              style={{ margin: 0, padding: "8px 16px", color: "#842029", fontSize: 12 }}
            >
              Some activity could not be loaded. Try opening the full activity log.
            </p>
          )}
          <div className="partner-dashboard__activity-scroll">
            <table
              className="partner-dashboard__activity-table"
              style={{
                width: "100%",
                borderCollapse: "collapse",
                fontSize: 12,
                textAlign: "left",
              }}
            >
            <thead>
              <tr style={{ background: "#f8fafc", color: "#667085" }}>
                {["Date & time", "Type", "Customer / month", "Details"].map(
                  (label) => (
                    <th
                      key={label}
                      scope="col"
                      style={{
                        padding: "6px 10px",
                        borderBottom: "1px solid #e8edf4",
                        fontSize: 10,
                        fontWeight: 700,
                        letterSpacing: 0.5,
                        textTransform: "uppercase",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {label}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, i) => {
                const ts = typeStyle(entry.type);
                return (
                  <tr
                    className="partner-dashboard__activity-row"
                    key={entry.id}
                    style={{ background: i % 2 === 0 ? "#fff" : "#fafafa" }}
                  >
                    <td
                      style={{
                        padding: "6px 10px",
                        borderBottom: "1px solid #f0f2f5",
                        color: "#667085",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <span className="partner-dashboard__mobile-label">
                        Date &amp; time
                      </span>
                      {fmt(entry.timestamp)}
                    </td>
                    <td
                      style={{
                        padding: "6px 10px",
                        borderBottom: "1px solid #f0f2f5",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <span className="partner-dashboard__mobile-label">
                        Type
                      </span>
                      <span
                        style={{
                          background: ts.bg,
                          color: ts.color,
                          borderRadius: 4,
                          padding: "2px 6px",
                          fontSize: 10,
                          fontWeight: 700,
                        }}
                      >
                        {ts.label}
                      </span>
                    </td>
                    <td
                      style={{
                        padding: "6px 10px",
                        borderBottom: "1px solid #f0f2f5",
                      }}
                    >
                      <span className="partner-dashboard__mobile-label">
                        Customer / month
                      </span>
                      <div style={{ fontWeight: 600, color: "#333" }}>
                        {isPayout(entry.type)
                          ? entry.month
                          : entry.customerName || "Unknown"}
                      </div>
                      {!isPayout(entry.type) && entry.customerEmail && (
                        <div style={{ color: "#667085", fontSize: 10 }}>
                          {entry.customerEmail}
                        </div>
                      )}
                    </td>
                    <td
                      style={{
                        padding: "6px 10px",
                        borderBottom: "1px solid #f0f2f5",
                        color: "#344054",
                        fontWeight: 600,
                        textAlign: "right",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <span className="partner-dashboard__mobile-label">
                        Details
                      </span>
                      {isPayout(entry.type)
                        ? `$${entry.amount}`
                        : isSubscription(entry.type)
                          ? "Subscribed"
                          : entry.packageCount == null
                            ? "—"
                            : `${entry.packageCount} pkg${entry.packageCount !== 1 ? "s" : ""}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};

const Partners = ({ user, partnerProfile, authLoading }) => {
  const [packageCountTotal, setPackageCountTotal] = useState(0);
  const [showInstructions, setShowInstructions] = useState(() =>
    partnerProfile?.id
      ? window.localStorage.getItem(instructionsStorageKey(partnerProfile.id)) !== "true"
      : true,
  );

  useEffect(() => {
    if (!partnerProfile?.id || !partnerProfile.approved) {
      setPackageCountTotal(0);
      return;
    }
    const unsub = onSnapshot(
      collection(db, "partners", partnerProfile.id, "packageCounts"),
      (snap) => {
        const total = snap.docs.reduce((sum, d) => sum + (Number(d.data().count) || 0), 0);
        setPackageCountTotal(Math.max(0, total));
      },
      (err) => {
        console.error("Error loading package count:", err);
        setPackageCountTotal(0);
      },
    );
    return () => unsub();
  }, [partnerProfile]);

  const handlePackagesDelivered = (deliveredCount) => {
    setPackageCountTotal((current) => Math.max(0, current - deliveredCount));
  };

  const pageStyle = { maxWidth: 1180, margin: "0 auto", padding: "clamp(20px, 4vw, 44px) clamp(14px, 3vw, 28px) 56px", color: "#172033" };
  const cardStyle = { background: "#fff", border: "1px solid #e8edf4", borderRadius: 18, boxShadow: "0 8px 24px rgba(16,24,40,.05)" };
  const quickLinkStyle = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 42, padding: "0 16px", borderRadius: 11, border: "1px solid #e1e7ef", background: "#fff", color: "#24334d", fontSize: 13, fontWeight: 700, textDecoration: "none" };

  if (authLoading) {
    return <div style={{ ...pageStyle, textAlign: "center", paddingTop: 90 }}><div style={{ ...cardStyle, maxWidth: 520, margin: "0 auto", padding: 32 }}><h2 style={{ margin: "0 0 8px" }}>Partner Portal</h2><p style={{ margin: 0, color: "#667085" }}>Loading partner access...</p></div></div>;
  }

  if (user && partnerProfile) {
    if (!partnerProfile.approved) {
      return (
        <div style={{ ...pageStyle, maxWidth: 760 }}>
          <section style={{ ...cardStyle, background: "linear-gradient(135deg,#111827,#24334d)", color: "#fff", padding: "clamp(24px,5vw,40px)", textAlign: "center", border: 0 }}>
            <div style={{ color: "#e4bd52", fontSize: 11, fontWeight: 800, letterSpacing: 1.5, textTransform: "uppercase" }}>Porch P.O. Box</div>
            <h2 style={{ margin: "10px 0", fontSize: 26 }}>Partner Portal</h2>
            <p style={{ color: "#e2e8f0", lineHeight: 1.65, margin: "0 auto 18px", maxWidth: 520 }}>
              {partnerProfile.status === "deactivated" ? "Your partner account has been deactivated. Please contact Porch P.O. Box for assistance." : "Your registration has been received and your partner application is being reviewed."}
            </p>
            <Link to="/partner/profile" style={{ ...quickLinkStyle, background: "#e4bd52", borderColor: "#e4bd52", color: "#172033" }}>View Partner Profile</Link>
          </section>
        </div>
      );
    }

    return (
      <main className="partner-dashboard">
          <DashboardWalkthrough
            partnerId={partnerProfile.id}
            loginKey={user.metadata?.lastSignInTime || user.uid}
          />
          {showInstructions && (
            <section className="partner-dashboard__instructions" style={cardStyle}>
              <div>
                <div className="partner-dashboard__instructions-label">
                  General instructions
                </div>
                <h2>Serving Porch P.O. Box customers</h2>
                <ol>
                  <li>Check in packages promptly when they arrive.</li>
                  <li>Store packages securely indoors until customer pickup.</li>
                  <li>Review pickup requests and prepare the requested packages.</li>
                  <li>Confirm the customer name and mark packages as picked up.</li>
                  <li>Keep your contact details, address, and operating hours current.</li>
                </ol>
              </div>
              <label>
                <input
                  type="checkbox"
                  onChange={(event) => {
                    if (!event.target.checked) return;
                    window.localStorage.setItem(
                      instructionsStorageKey(partnerProfile.id),
                      "true",
                    );
                    setShowInstructions(false);
                  }}
                />
                Remove from dashboard
              </label>
            </section>
          )}
          <section id="partner-dashboard-overview" className="partner-dashboard__hero" style={{ ...cardStyle, position: "relative", overflow: "hidden", background: "linear-gradient(120deg,#111827 0%,#1d2b43 68%,#263b57 100%)", color: "#fff", border: 0 }}>
          <div aria-hidden="true" style={{ position: "absolute", width: 260, height: 260, right: -100, top: -145, borderRadius: "50%", border: "1px solid rgba(228,189,82,.22)", boxShadow: "0 0 0 28px rgba(228,189,82,.04),0 0 0 58px rgba(228,189,82,.03)" }} />
          <div className="partner-dashboard__hero-content">
            <div className="partner-dashboard__intro">
              <div style={{ color: "#e4bd52", fontSize: 11, fontWeight: 800, letterSpacing: 1.6, textTransform: "uppercase", textAlign: "center" }}>Partner Dashboard</div>
              <h1 style={{ margin: "9px 0 8px", fontSize: "clamp(25px,4vw,34px)", lineHeight: 1.15, letterSpacing: "-.7px" }}>{partnerProfile.businessName || "Your Location"}</h1>
              {(partnerProfile.firstName || partnerProfile.lastName) && (
                <p style={{ margin: "0 0 8px", color: "#d5deeb", fontSize: 13 }}>
                  Contact: {[partnerProfile.firstName, partnerProfile.lastName].filter(Boolean).join(" ")}
                </p>
              )}
              <p className="partner-dashboard__description" style={{ maxWidth: 510, color: "#d5deeb", fontSize: 14, lineHeight: 1.65 }}>Your package hub at a glance. Manage incoming parcels, keep track of customer pickups, and review recent activity.</p>
            </div>
            <div
              className="partner-dashboard__stock"
              style={{
                padding: "8px 12px",
                borderRadius: 15,
                background: "rgba(255,255,255,.08)",
                border: "1px solid rgba(255,255,255,.13)",
              }}
            >
              <div
                aria-hidden="true"
                style={{
                  width: 32,
                  height: 32,
                  flexShrink: 0,
                  display: "grid",
                  placeItems: "center",
                  borderRadius: 10,
                  background: "rgba(228,189,82,.16)",
                  color: "#f2cf70",
                  fontSize: 18,
                }}
              >
                📦
              </div>
              <div className="partner-dashboard__stock-content">
                <div className="partner-dashboard__stock-label">
                  Packages in stock
                </div>
                <div className="partner-dashboard__stock-count">
                  {packageCountTotal}
                </div>
              </div>
            </div>
          </div>
        </section>

        <nav id="partner-dashboard-actions" className="partner-dashboard__shortcuts" aria-label="Partner dashboard shortcuts" style={cardStyle}>
          <Link className="partner-dashboard__check-in" to="/partner/package-check-in" style={{ ...quickLinkStyle, background: "#e4bd52", borderColor: "#e4bd52", color: "#172033" }}><span aria-hidden="true">＋</span> Check In Packages</Link>
          <Link to="/partner/activity-log" style={quickLinkStyle}>Activity Log <span aria-hidden="true">↗</span></Link>
          <Link to="/partner/profile" style={quickLinkStyle}>Partner Profile <span aria-hidden="true">↗</span></Link>
        </nav>

        <section id="partner-dashboard-requests" className="partner-dashboard__section partner-dashboard__customers" style={cardStyle}>
          <PartnerCustomerApprovals />
        </section>

        <section id="partner-dashboard-packages" className="partner-dashboard__section partner-dashboard__customers" style={cardStyle}>
          <CustomerList vendorId={partnerProfile.id} partnerLocationName={partnerProfile.businessName || partnerProfile.streetAddress || "Unnamed partner"} onPackagesDelivered={handlePackagesDelivered} />
        </section>

        <section id="partner-dashboard-activity" className="partner-dashboard__section partner-dashboard__activity" style={cardStyle}><ActivityPanel partnerProfile={partnerProfile} /></section>
      </main>
    );
  }

  return (
    <div style={{ ...pageStyle, maxWidth: 760, paddingTop: 64 }}>
      <section style={{ ...cardStyle, background: "linear-gradient(135deg,#111827,#24334d)", color: "#fff", border: 0, padding: "clamp(26px,5vw,42px)", textAlign: "center" }}>
        <div style={{ color: "#e4bd52", fontSize: 11, fontWeight: 800, letterSpacing: 1.5, textTransform: "uppercase" }}>Porch P.O. Box</div>
        <h1 style={{ margin: "10px 0", fontSize: 28 }}>Partner Portal</h1>
        <p style={{ color: "#d5deeb", lineHeight: 1.65, maxWidth: 500, margin: "0 auto 22px" }}>Log in to manage packages at your location, or register to apply to become a Porch P.O. Box partner.</p>
        <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 10 }}>
          <Link to="/partner/login" style={{ ...quickLinkStyle, background: "#e4bd52", borderColor: "#e4bd52", color: "#172033", minWidth: 145 }}>Partner Login</Link>
          <Link to="/apply" style={{ ...quickLinkStyle, background: "rgba(255,255,255,.08)", borderColor: "rgba(255,255,255,.2)", color: "#fff", minWidth: 145 }}>Register &amp; Apply</Link>
        </div>
        {user && !partnerProfile && <p style={{ margin: "22px auto 0", color: "#d5deeb", maxWidth: 520, fontSize: 13, lineHeight: 1.6 }}>You're signed in but don't have a partner account yet. If you registered with email and password, use Partner Login with those credentials instead of Google. Otherwise, <Link to="/apply" style={{ color: "#f2cf70" }}>complete partner registration here</Link>.</p>}
      </section>
    </div>
  );
};

export default Partners;
