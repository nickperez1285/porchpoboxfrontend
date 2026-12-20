import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { collection, doc, getDoc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";
import PrefLocationModal from "./PrefLocationModal";
import { apiPost } from "../utils/apiClient";
import "./Profile.css";

const Card = ({ children, className = "" }) => (
  <div className={`data-card ${className}`}>{children}</div>
);

const SectionLabel = ({ children }) => (
  <div className="section-label">{children}</div>
);

const locationInstructionsStorageKey = (userId) =>
  `porchpobox:profile-location-instructions-hidden:${userId}`;

const pickupTimeOptions = (storeHours) => {
  const matches = [
    ...String(storeHours || "").matchAll(
      /(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*[–-]\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/gi,
    ),
  ];
  const options = [];
  const toMinutes = (hour, minute, period) =>
    (Number(hour) % 12) * 60 +
    Number(minute || 0) +
    (String(period).toUpperCase() === "PM" ? 12 * 60 : 0);

  matches.forEach((match) => {
    const start = toMinutes(match[1], match[2], match[3]);
    let end = toMinutes(match[4], match[5], match[6]);
    if (end <= start) end += 1440;
    for (let minutes = Math.ceil(start / 15) * 15; minutes <= end; minutes += 15) {
      const normalized = minutes % 1440;
      const hour24 = Math.floor(normalized / 60);
      const minute = normalized % 60;
      const period = hour24 >= 12 ? "PM" : "AM";
      const hour12 = hour24 % 12 || 12;
      options.push({
        value: `${String(hour24).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
        label: `${hour12}:${String(minute).padStart(2, "0")} ${period}`,
      });
    }
  });

  return options.filter(
    (option, index, all) =>
      all.findIndex((candidate) => candidate.value === option.value) === index,
  );
};

const Profile = ({ user }) => {
  const [profileData, setProfileData] = useState(null);
  const [packageHistory, setPackageHistory] = useState([]);
  const [packagesLoading, setPackagesLoading] = useState(false);
  const [packageNotice, setPackageNotice] = useState(null);
  const [showPrefModal, setShowPrefModal] = useState(false);
  const [pickupRequestId, setPickupRequestId] = useState("");
  const [pickupMessage, setPickupMessage] = useState("");
  const [pickupError, setPickupError] = useState("");
  const [pickupTimes, setPickupTimes] = useState({});
  const [preferredPartner, setPreferredPartner] = useState(null);
  const [locationInstructionsHidden, setLocationInstructionsHidden] = useState(
    () =>
      user?.uid
        ? window.localStorage.getItem(
            locationInstructionsStorageKey(user.uid),
          ) === "true"
        : false,
  );
  const customerName =
    user.displayName || profileData?.name || "[customer name]";

  const currentPackagesWaiting = packageHistory.reduce(
    (sum, entry) => sum + (Number(entry.currentWaiting) || 0),
    0,
  );

  useEffect(() => {
    let isCancelled = false;

    if (!user?.uid) {
      setProfileData(null);
      setPackageHistory([]);
      setPackageNotice(null);
      setPackagesLoading(false);
      return;
    }

    setProfileData(null);
    setPackageHistory([]);
    setPackageNotice(null);

    // 1. Subscribe to User Profile
    const unsubscribeProfile = onSnapshot(
      doc(db, "users", user.uid),
      (snapshot) => {
        if (!isCancelled && snapshot.exists()) setProfileData(snapshot.data());
      },
      (error) => {
        if (isCancelled) return;
        if (error.code === "permission-denied") {
          console.error(
            "CRITICAL: Permission denied reading user doc. Check /users/{userId} rule.",
            error,
          );
        } else {
          console.error("Error loading user profile:", error);
        }
      },
    );

    // 2. Subscribe to Package History
    setPackagesLoading(true);
    let hasInitialHistorySnapshot = false;
    let previousWaitingByPartner = new Map();
    const unsubscribePackageHistory = onSnapshot(
      collection(db, "users", user.uid, "packageHistory"),
      (snapshot) => {
        if (isCancelled) return;
        const nextHistory = snapshot.docs.map((entry) => ({
          partnerId: entry.id,
          ...entry.data(),
        }));

        const newPackages = [];
        if (hasInitialHistorySnapshot) {
          nextHistory.forEach((entry) => {
            const currentWaiting = Number(entry.currentWaiting) || 0;
            const previousWaiting =
              previousWaitingByPartner.get(entry.partnerId) || 0;
            const increase = currentWaiting - previousWaiting;
            if (increase > 0) {
              newPackages.push({
                partnerName: entry.partnerName || "your partner location",
                count: increase,
              });
            }
          });
        }

        previousWaitingByPartner = new Map(
          nextHistory.map((entry) => [
            entry.partnerId,
            Number(entry.currentWaiting) || 0,
          ]),
        );
        hasInitialHistorySnapshot = true;
        setPackageHistory(nextHistory);
        setPackagesLoading(false);

        if (newPackages.length > 0) {
          setPackageNotice({
            packageCount: newPackages.reduce(
              (sum, entry) => sum + entry.count,
              0,
            ),
            partnerNames: [
              ...new Set(newPackages.map((entry) => entry.partnerName)),
            ],
          });
        }
      },
      (error) => {
        if (isCancelled) return;
        if (error.code === "permission-denied") {
          console.error(
            "CRITICAL: Permission denied reading packageHistory. Check /users/{userId}/packageHistory rule.",
            error,
          );
        } else {
          console.error("Error loading package history:", error);
        }
        setPackagesLoading(false);
        setPackageHistory([]);
      },
    );

    return () => {
      isCancelled = true;
      unsubscribeProfile();
      unsubscribePackageHistory();
    };
  }, [user.uid]);

  useEffect(() => {
    let cancelled = false;
    const partnerId = profileData?.prefLocation?.id;
    if (!partnerId) {
      setPreferredPartner(null);
      return;
    }

    getDoc(doc(db, "partners", partnerId)).then(
      (snapshot) => {
        if (cancelled) return;
        setPreferredPartner(
          snapshot.exists()
            ? { id: snapshot.id, ...snapshot.data() }
            : null,
        );
      },
      (error) => {
        if (cancelled) return;
        console.error("Unable to load preferred partner details:", error);
        setPreferredPartner(null);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [profileData?.prefLocation?.id]);

  const [addressCopied, setAddressCopied] = useState(false);

  const handleShareReferral = () => {
    const shareData = {
      title: "Join Porch P.O. Box",
      text: `Get your packages delivered securely to a local business! Use my referral code: ${displayReferral}`,
      url: window.location.origin,
    };

    if (navigator.share) {
      navigator
        .share(shareData)
        .catch((err) => console.log("Error sharing", err));
    } else {
      navigator.clipboard.writeText(shareData.text);
      alert("Referral info copied to clipboard!");
    }
  };

  const notifyPartnerForPickup = async (partnerId, pickupTime) => {
    if (!pickupTime) {
      setPickupError("Choose a pickup time during the partner's operating hours.");
      return;
    }
    setPickupRequestId(partnerId);
    setPickupMessage("");
    setPickupError("");
    try {
      const response = await apiPost("/api/notifications/pickup-request", {
        partnerId,
        pickupTime,
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "Unable to notify the partner.");
      }
      setPickupMessage(
        "The partner has been notified that you are coming for pickup.",
      );
    } catch (error) {
      console.error("Unable to request package pickup:", error);
      setPickupError(error.message || "Unable to notify the partner.");
    } finally {
      setPickupRequestId("");
    }
  };

  const displayReferral =
    profileData?.referralCode ||
    (user?.email ? user.email.substring(0, 2).toUpperCase() + "26" : "—");

  const hasPrefLocation = !!(
    profileData?.prefLocation &&
    (profileData.prefLocation.id ||
      profileData.prefLocation.businessName ||
      profileData.prefLocation.streetAddress)
  );
  const hasAcceptedPrefLocation =
    hasPrefLocation && profileData.prefLocation.status !== "pending";
  const isEndedTrial =
    profileData?.status === "inactive" &&
    !profileData?.subscribedAt &&
    Number(profileData?.packagesDelivered) > 0;

  const hideLocationInstructions = () => {
    setLocationInstructionsHidden(true);
    if (user?.uid) {
      window.localStorage.setItem(
        locationInstructionsStorageKey(user.uid),
        "true",
      );
    }
  };

  return (
    <div className="profile-wrap">
      <div className="profile-container">
        {/* ── Hero ── */}
        {isEndedTrial ? (
          <section className="profile-trial-ended" aria-labelledby="trial-ended-title">
            <div className="profile-trial-ended-eyebrow">Your trial has ended</div>
            <h1 id="trial-ended-title">
              If you would like to continue using our services, please
              subscribe now.
            </h1>
            <p>
              Your package history, referral code, and account settings are
              still available below.
            </p>
            <Link to="/plans" className="profile-trial-ended-button">
              View subscription plans
            </Link>
          </section>
        ) : (
        <div className="profile-hero">
          <div style={{ minWidth: 0, flex: "1 1 260px" }}>
            <div className="profile-hero-eyebrow">My Profile</div>
            <div className="profile-hero-title">
              {user.displayName || profileData?.name || "Account Holder"}
            </div>
            <div className="profile-hero-email">{user.email}</div>
          </div>
          {(() => {
            const isSubActive =
              profileData?.status === "active" ||
              profileData?.status === "member";
            const subLabel = isSubActive
              ? "Active"
              : profileData?.status === "trial"
                ? "Trial"
                : isEndedTrial
                  ? "Trial ended"
                  : "Inactive";
            const subClass = isSubActive
              ? "profile-status--active"
              : profileData?.status === "trial"
                ? "profile-status--trial"
                : "profile-status--inactive";
            const card = (
              <div
                className={`profile-hero-sub-card ${isSubActive ? "profile-hero-sub-card--ok" : "profile-hero-sub-card--warn"}`}
              >
                {profileData?.status === "trial" && (
                  <div className="profile-trial-popup">
                    Your first delivery is still free on your trial.
                  </div>
                )}
                <div className="profile-hero-sub-label">Subscription</div>
                <div className="profile-hero-sub-body">
                  <span className={`profile-status-pill ${subClass}`}>
                    {subLabel}
                  </span>
                  {!isSubActive && (
                    <span className="profile-sub-cta">
                      {profileData?.status === "trial"
                        ? "You have ONE FREE delivery left."
                        : isEndedTrial
                          ? "Your trial period is over. If you enjoyed using Porch P.O. Box, subscribe now to continue."
                          : "Your subscription is inactive. Choose a plan to continue."}
                    </span>
                  )}
                </div>
              </div>
            );
            return isSubActive ? (
              card
            ) : (
              <Link to="/plans" className="profile-sub-link-wrap">
                {card}
              </Link>
            );
          })()}
        </div>
        )}

        {!isEndedTrial && packageNotice && (
          <section
            className="profile-package-notice"
            role="status"
            aria-live="polite"
            aria-atomic="true"
          >
            <div className="profile-package-notice-icon" aria-hidden="true">
              📦
            </div>
            <div className="profile-package-notice-content">
              <div className="profile-package-notice-title">
                {packageNotice.packageCount === 1
                  ? "A new package just arrived"
                  : `${packageNotice.packageCount} new packages just arrived`}
              </div>
              <p className="profile-package-notice-text">
                {packageNotice.partnerNames.length === 1
                  ? `Checked in at ${packageNotice.partnerNames[0]}.`
                  : `Checked in at ${packageNotice.partnerNames.join(", ")}.`}
              </p>
            </div>
            <div className="profile-package-notice-actions">
              <Link to="/profile/packages">View package history</Link>
              <button
                type="button"
                onClick={() => setPackageNotice(null)}
                aria-label="Dismiss new package notification"
              >
                Dismiss
              </button>
            </div>
          </section>
        )}

        {/* ── Delivery Address ── (single section: choose a partner, or show the saved address) */}
        {!isEndedTrial && <div style={{ marginBottom: 28 }}>
          {showPrefModal && (
            <PrefLocationModal
              user={user}
              onDone={() => setShowPrefModal(false)}
            />
          )}
          {hasAcceptedPrefLocation ? (
            <div className="profile-address-card">
              <div className="profile-address-header">
                <div>
                  <div className="profile-address-label">
                    <span>📦</span> Your Package Delivery Address
                  </div>}
                  <div className="address-visual-box">
                    {profileData.prefLocation.partnerContactName && (
                      <div className="profile-address-name">
                        {profileData.prefLocation.partnerContactName}
                      </div>
                    )}
                    <div className="profile-address-name">
                      {profileData.prefLocation.id ? (
                        <Link
                          to={`/partner/${profileData.prefLocation.id}`}
                          className="profile-partner-link"
                        >
                          {profileData.prefLocation.businessName}
                        </Link>
                      ) : hasPrefLocation ? (
                        <div className="profile-location-cta">
                          <div className="profile-location-cta-icon">⏳</div>
                          <div className="profile-location-cta-body">
                            <div className="profile-address-label">
                              Pending Partner Approval
                            </div>
                            <div className="profile-location-cta-title">
                              Your request was sent to {profileData.prefLocation.businessName}
                            </div>
                            <p style={{ margin: "8px 0 0", color: "#667085", fontSize: 13 }}>
                              Your shipping address will be shown here after the partner
                              accepts you as a customer.
                            </p>
                          </div>
                        </div>
                      ) : (
                        profileData.prefLocation.businessName
                      )}
                    </div>
                    <div className="profile-address-vendor">
                      HOLD FOR {customerName}
                    </div>
                    {profileData.prefLocation.streetAddress ? (
                      <div className="profile-address-text">
                        {profileData.prefLocation.streetAddress}
                      </div>
                    ) : null}
                    {[
                      profileData.prefLocation.city,
                      profileData.prefLocation.state,
                      profileData.prefLocation.zipCode,
                    ]
                      .filter(Boolean)
                      .join(", ") ? (
                      <div className="profile-address-text">
                        {[
                          profileData.prefLocation.city,
                          profileData.prefLocation.state,
                          profileData.prefLocation.zipCode,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </div>
                    ) : null}
                    {!profileData.prefLocation.streetAddress &&
                      ![
                        profileData.prefLocation.city,
                        profileData.prefLocation.state,
                        profileData.prefLocation.zipCode,
                      ].filter(Boolean).length && (
                        <div className="profile-address-note">
                          Full street address will appear here once your partner
                          completes their profile, or set a location in
                          settings.
                        </div>
                      )}
                  </div>}
                  <p className="profile-address-hint">
                    Ship packages to this address and include "HOLD FOR
                    [customer name]" as a separate line in the address. Your
                    packages will be securely stored until pickup.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-copy-address"
                  onClick={() => {
                    setAddressCopied(true);
                    setTimeout(() => setAddressCopied(false), 2000); // Reset after 2 seconds

                    const addr = [
                      profileData.prefLocation.partnerContactName || "",
                      `HOLD FOR ${customerName}`,
                      profileData.prefLocation.businessName,
                      profileData.prefLocation.streetAddress,
                      [
                        profileData.prefLocation.city,
                        profileData.prefLocation.state,
                        profileData.prefLocation.zipCode,
                      ]
                        .filter(Boolean)
                        .join(", "),
                    ]
                      .filter(Boolean)
                      .join("\n");
                    navigator.clipboard.writeText(addr);
                  }}
                >
                  {addressCopied ? "✅ Copied!" : "📋 Copy Address"}
                </button>
              </div>
            </div>
          ) : hasPrefLocation ? (
            <div className="profile-location-cta profile-location-cta--pending">
              <div className="profile-location-cta-icon" aria-hidden="true">
                ⏳
              </div>
              <div className="profile-location-cta-body">
                <div className="profile-address-label">
                  Preferred Location Status
                </div>
                <div
                  className="profile-location-cta-title"
                  role="status"
                >
                  Awaiting partner approval
                </div>
                <p className="profile-location-pending-text">
                  Your request was sent to{" "}
                  <strong>{profileData.prefLocation.businessName}</strong>.
                  Your shipping address will appear after the partner accepts
                  you as a customer.
                </p>
                <div className="profile-location-pending-actions">
                  <Link
                    to="/profile/settings?highlight=location"
                    className="profile-location-pending-link"
                  >
                    Change location
                  </Link>
                  {profileData.prefLocation.email ? (
                    <a
                      href={`mailto:${profileData.prefLocation.email}`}
                      className="profile-location-pending-link"
                    >
                      Contact partner
                    </a>
                  ) : profileData.prefLocation.phoneNumber ? (
                    <a
                      href={`tel:${profileData.prefLocation.phoneNumber}`}
                      className="profile-location-pending-link"
                    >
                      Contact partner
                    </a>
                  ) : (
                    <Link
                      to={`/partner/${profileData.prefLocation.id}`}
                      className="profile-location-pending-link"
                    >
                      Contact partner
                    </Link>
                  )}
                </div>
              </div>
            </div>
          ) : null}
          {profileData && !locationInstructionsHidden && (
            <div className="profile-location-cta">
              <div className="profile-location-cta-icon">📍</div>
              <div className="profile-location-cta-body">
                <div className="profile-address-label">
                  <span>📦</span>{" "}
                  {hasAcceptedPrefLocation
                    ? "Delivery Instructions"
                    : "Getting Started"}
                </div>
                <div className="profile-location-cta-title">
                  {hasAcceptedPrefLocation
                    ? "How to use your Porch P.O. Box delivery address"
                    : "How to set up your Porch P.O. Box delivery address"}
                </div>
                <ol className="profile-location-instructions">
                  {!hasPrefLocation && (
                    <li>Choose your preferred Porch P.O. Box location.</li>
                  )}
                  {hasPrefLocation &&
                    profileData.prefLocation.status === "pending" && (
                      <li>
                        Your request is awaiting partner approval. Your
                        shipping address and contact information will appear
                        after acceptance.
                      </li>
                    )}
                  {hasAcceptedPrefLocation ? (
                    <li>
                      Ship packages to the address shown above and include
                      "HOLD FOR [customer name]" on a separate line.
                    </li>
                  ) : (
                    <>
                      <li>
                        Check for verification from your partner that you have
                        been accepted as their client by email or on your user
                        page.
                      </li>
                      {!hasPrefLocation && (
                        <li>
                          Your new Porch P.O. Box shipping address and contact
                          information will be shown after your partner has
                          accepted you.
                        </li>
                      )}
                    </>
                  )}
                  {!hasAcceptedPrefLocation && (
                    <li>
                      When shipping to your partner, put your name, c/o Porch
                      P.O. Box, and the partner address.
                    </li>
                  )}
                  <li>Await notification that your package has arrived.</li>
                  <li>Pick up your package during the listed partner hours.</li>
                </ol>
                <label className="profile-location-instructions-dismiss">
                  <input
                    type="checkbox"
                    checked={false}
                    onChange={(event) => {
                      if (event.target.checked) hideLocationInstructions();
                    }}
                  />
                  Hide these instructions from my profile
                </label>
              </div>
              {!hasPrefLocation && (
                <button
                  type="button"
                  className="profile-location-cta-btn"
                  onClick={() => setShowPrefModal(true)}
                >
                  Select Location
                </button>
              )}
            </div>
          )}
        </div>}

        {/* ── Main Grid ── */}
        <div className="profile-data-grid">
          {/* Package History */}
          <Card>
            <div className="card-header">
              <SectionLabel>Package History</SectionLabel>
              <Link to="/profile/packages" className="view-history-link">
                View Full History →
              </Link>
            </div>
            <div className="stats-grid">
              <div
                className={`stat-box ${currentPackagesWaiting > 0 ? "stat-box--active" : ""}`}
              >
                <div className="stat-label">Waiting</div>
                <div
                  className={`stat-value ${currentPackagesWaiting > 0 ? "stat-value--active" : ""}`}
                >
                  {currentPackagesWaiting}
                </div>
              </div>
              <div className="stat-box">
                <div className="stat-label">Picked Up</div>
                <div className="stat-value">
                  {Number(profileData?.packagesDelivered) || 0}
                </div>
              </div>
            </div>

            {packagesLoading ? (
              <p className="profile-address-note">Loading...</p>
            ) : packageHistory.length === 0 ? (
              <p className="profile-address-note">No package history yet.</p>
            ) : (
              <div className="package-list">
                {pickupMessage && (
                  <p role="status" className="profile-address-note">
                    {pickupMessage}
                  </p>
                )}
                {pickupError && (
                  <p
                    role="alert"
                    className="profile-address-note"
                    style={{ color: "#b42318" }}
                  >
                    {pickupError}
                  </p>
                )}
                {packageHistory.map((pkg) => (
                  <div
                    key={pkg.partnerId}
                    className="package-item"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 12,
                    }}
                  >
                    <Link
                      to={`/partner/${pkg.partnerId}`}
                      className="package-vendor"
                    >
                      📍 {pkg.partnerName}
                    </Link>
                    <div className="package-details">
                      <div>
                        <div className="package-detail-label">Received</div>
                        <div className="package-detail-value">
                          {Number(pkg.totalReceived) || 0}
                        </div>
                      </div>
                      <div>
                        <div className="package-detail-label">Picked Up</div>
                        <div className="package-detail-value">
                          {Number(pkg.totalPickedUp) || 0}
                        </div>
                      </div>
                      <div>
                        <div className="package-detail-label">Waiting</div>
                        <div
                          className={`package-detail-value ${pkg.currentWaiting > 0 ? "package-detail-value--active" : ""}`}
                        >
                          {Number(pkg.currentWaiting) || 0}
                        </div>
                      </div>
                    </div>
                    {Number(pkg.currentWaiting) > 0 && (
                      <div className="profile-pickup-request">
                        <label htmlFor={`pickup-time-${pkg.partnerId}`}>
                          Planned pickup time
                        </label>
                        <select
                          id={`pickup-time-${pkg.partnerId}`}
                          className="reg-input"
                          value={pickupTimes[pkg.partnerId] || ""}
                          onChange={(event) =>
                            setPickupTimes((current) => ({
                              ...current,
                              [pkg.partnerId]: event.target.value,
                            }))
                          }
                        >
                          <option value="">Select a pickup time</option>
                          {pickupTimeOptions(
                            preferredPartner?.id === pkg.partnerId
                              ? preferredPartner.storeHours
                              : "",
                          ).map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        <span className="profile-pickup-hours">
                          Operating hours:{" "}
                          {preferredPartner?.id === pkg.partnerId
                            ? preferredPartner.storeHours || "Not provided"
                            : "Not provided"}
                        </span>
                        <button
                          type="button"
                          className="btn-profile-action"
                          disabled={
                            pickupRequestId === pkg.partnerId ||
                            !pickupTimes[pkg.partnerId]
                          }
                          onClick={() =>
                            notifyPartnerForPickup(
                              pkg.partnerId,
                              pickupTimes[pkg.partnerId],
                            )
                          }
                        >
                          {pickupRequestId === pkg.partnerId
                            ? "Notifying partner..."
                            : pkg.pickupRequestStatus === "pending"
                              ? "Notify partner again"
                              : "Notify partner I’m picking up"}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Account */}
          <Card className="card--alt">
            <SectionLabel>Account</SectionLabel>

            {/* Preferred Location */}
            {!isEndedTrial && (
            <div
              className={`card-section ${profileData?.prefLocation?.status !== "pending" && profileData?.prefLocation ? "card-section--location-ok" : "card-section--location-warn"}`}
            >
              <div className="section-label-inner">Preferred Location</div>
              {profileData?.prefLocation ? (
                <>
                  <div className="location-name">
                    {(preferredPartner?.businessName ||
                      profileData.prefLocation.businessName)}
                  </div>
                  <div
                    role="status"
                    style={{
                      margin: "6px 0",
                      color:
                        profileData.prefLocation.status === "pending"
                          ? "#856404"
                          : "#1a7f37",
                      fontSize: 13,
                      fontWeight: 700,
                    }}
                  >
                    {profileData.prefLocation.status === "pending"
                      ? "Pending partner approval"
                      : "Accepted by partner"}
                  </div>
                  {profileData.prefLocation.status !== "pending" &&
                    preferredPartner && (
                      <div className="profile-inline-partner-details">
                        <div className="location-address">
                          {[
                            preferredPartner.streetAddress,
                            preferredPartner.city,
                            preferredPartner.state,
                            preferredPartner.zipCode,
                          ]
                            .filter(Boolean)
                            .join(", ")}
                        </div>
                        {[preferredPartner.firstName, preferredPartner.lastName]
                          .filter(Boolean)
                          .length > 0 && (
                          <div className="location-partner-detail">
                            Contact:{" "}
                            {[preferredPartner.firstName, preferredPartner.lastName]
                              .filter(Boolean)
                              .join(" ")}
                          </div>
                        )}
                        {preferredPartner.phoneNumber && (
                          <div className="location-partner-detail">
                            Phone:{" "}
                            <a href={`tel:${preferredPartner.phoneNumber}`}>
                              {preferredPartner.phoneNumber}
                            </a>
                          </div>
                        )}
                        {preferredPartner.email && (
                          <div className="location-partner-detail">
                            Email:{" "}
                            <a href={`mailto:${preferredPartner.email}`}>
                              {preferredPartner.email}
                            </a>
                          </div>
                        )}
                        <div className="location-partner-detail">
                          Hours: {preferredPartner.storeHours || "Not provided"}
                        </div>
                      </div>
                    )}
                  {profileData.prefLocation.status !== "pending" &&
                    !preferredPartner &&
                    profileData.prefLocation.streetAddress && (
                      <div className="location-address">
                        {[
                          profileData.prefLocation.streetAddress,
                          profileData.prefLocation.city,
                          profileData.prefLocation.state,
                          profileData.prefLocation.zipCode,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </div>
                    )}
                  {profileData.prefLocation.status === "pending" && (
                    <p style={{ margin: "6px 0 0", color: "#667085", fontSize: 13 }}>
                      The shipping address will appear after the partner accepts
                      your request.
                    </p>
                  )}
                  <div className="location-actions">
                    <Link
                      to="/profile/settings?highlight=location"
                      className="change-location-link"
                    >
                      Change location
                    </Link>
                  </div>
                </>
              ) : (
                <Link to="/profile/settings" className="location-empty-link">
                  ⚠️ No location set — tap to choose one
                </Link>
              )}
            </div>
            )}

            {/* Referral Code */}
            <div className="card-section">
              <div className="section-label-inner">Your Referral Code</div>
              <div className="referral-code-wrap">
                <span className="referral-code-text">{displayReferral}</span>
                {displayReferral !== "—" && (
                  <button
                    type="button"
                    className="btn-copy-mini"
                    onClick={() =>
                      navigator.clipboard
                        .writeText(displayReferral)
                        .then(() => alert("Referral code copied!"))
                    }
                  >
                    Copy
                  </button>
                )}
                {displayReferral !== "—" && (
                  <button
                    type="button"
                    className="btn-share-mini"
                    onClick={handleShareReferral}
                  >
                    Share
                  </button>
                )}
              </div>
              <div className="referral-hint">
                Share with a business to refer them as a partner.
              </div>
            </div>

            {/* Actions */}
            <div className="profile-actions">
              <Link to="/profile/settings" className="btn-profile-action">
                ⚙️ Settings
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default Profile;
