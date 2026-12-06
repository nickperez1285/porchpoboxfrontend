import React, { useEffect, useState, useMemo } from "react";
import { db } from "../firebase";
import PartnerStatusLegend from "./PartnerStatusLegend";
import { apiPost } from "../utils/apiClient";
import {
  collection,
  onSnapshot,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  orderBy,
} from "firebase/firestore";

const CustomerList = ({
  vendorId,
  partnerLocationName,
  onPackagesDelivered,
}) => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedUserIds, setExpandedUserIds] = useState([]);
  const [userDetails, setUserDetails] = useState({});
  const [userActivityLog, setUserActivityLog] = useState({});
  const [deliveringUserId, setDeliveringUserId] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [packageQuantities, setPackageQuantities] = useState({});
  const [sortBy, setSortBy] = useState("name");

  const sortedUsers = useMemo(() => {
    const sorted = [...users];
    if (sortBy === "packageCount") {
      sorted.sort((a, b) => {
        if ((b.packageCount || 0) !== (a.packageCount || 0)) {
          return (b.packageCount || 0) - (a.packageCount || 0);
        }
        return (a.name || "").localeCompare(b.name || "");
      });
    } else {
      sorted.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    }
    return sorted;
  }, [users, sortBy]);

  useEffect(() => {
    if (!vendorId) {
      setUsers([]);
      setLoading(false);
      return () => {};
    }

    // Drive the list from the packageCounts subcollection
    const unsubscribePackageCounts = onSnapshot(
      collection(db, "partners", vendorId, "packageCounts"),
      (snapshot) => {
        setError("");
        const usersList = snapshot.docs
          .map((d) => ({
            id: d.id,
            ...d.data(),
            packageCount: Number(d.data().count) || 0,
            totalReceived:
              Number(d.data().totalReceived) || Number(d.data().count) || 0,
            totalPickedUp: Number(d.data().totalPickedUp) || 0,
            holdForResubscribe: Boolean(d.data().holdForResubscribe),
          }))
          .filter((u) => u.packageCount > 0);

        setUsers(usersList);
        setLoading(false);
      },
      (snapshotError) => {
        console.error("Error fetching partner package counts:", snapshotError);
        setError("Unable to load active deliveries.");
        setLoading(false);
      },
    );

    return () => unsubscribePackageCounts();
  }, [vendorId]);

  // Fetch live user status from the users collection
  useEffect(() => {
    if (users.length === 0) return;
    let cancelled = false;
    const ids = users
      .filter((u) => !userDetails[u.id])
      .map((u) => u.id);
    if (ids.length === 0) return;
    Promise.all(ids.map((id) => getDoc(doc(db, "users", id)))).then(
      (snaps) => {
        if (cancelled) return;
        const updates = {};
        snaps.forEach((snap) => {
          if (snap.exists()) updates[snap.id] = snap.data();
        });
        setUserDetails((prev) => ({ ...prev, ...updates }));
      },
      () => {},
    );
    return () => { cancelled = true; };
  }, [users, userDetails]);

  const toggleExpanded = async (userId) => {
    const isExpanding = !expandedUserIds.includes(userId);
    if (isExpanding) {
      setExpandedUserIds((prev) => [...prev, userId]);
      if (!userDetails[userId]) {
        try {
          const snap = await getDoc(doc(db, "users", userId));
          if (snap.exists()) {
            setUserDetails((prev) => ({ ...prev, [userId]: snap.data() }));
          }
        } catch (err) {
          console.error("Error fetching user details:", err);
        }
      }
      if (!userActivityLog[userId] && vendorId) {
        try {
          const q = query(
            collection(db, "partners", vendorId, "activityLog"),
            where("customerId", "==", userId),
            orderBy("timestamp", "desc"),
          );
          const snap = await getDocs(q);
          setUserActivityLog((prev) => ({
            ...prev,
            [userId]: snap.docs.map((d) => ({ id: d.id, ...d.data() })),
          }));
        } catch (err) {
          console.error("Error fetching user activity log:", err);
        }
      }
    } else {
      setExpandedUserIds((prev) => prev.filter((id) => id !== userId));
    }
  };

  const handleDeliverSelected = async () => {
    if (selectedUserIds.length === 0) {
      return;
    }

    const selectedUsers = users.filter((user) =>
      selectedUserIds.includes(user.id),
    );
    const totalPackages = selectedUsers.reduce(
      (sum, user) => sum + getNormalizedPackageQuantity(user.id),
      0,
    );

    const confirmed = window.confirm(
      `Deliver ${totalPackages} package(s) for ${selectedUsers.length} customer(s)?`,
    );
    if (!confirmed) {
      return;
    }

    setDeliveringUserId("bulk");
    setError("");

    try {
      const deliveryPayload = selectedUsers
        .map((user) => ({
          id: user.id,
          name: user.name || "",
          email: user.email || "",
          packageCount: getNormalizedPackageQuantity(user.id),
        }))
        .filter((recipient) => recipient.packageCount > 0);

      if (deliveryPayload.length > 0) {
        const response = await apiPost("/api/notifications/package-delivery", {
          partnerId: vendorId,
          partnerName: partnerLocationName,
          recipients: deliveryPayload,
        });

        if (!response.ok) {
          const responseText = await response.text();
          let body = null;

          try {
            body = responseText ? JSON.parse(responseText) : null;
          } catch (parseError) {
            body = null;
          }

          throw new Error(
            body?.message || responseText || "Package delivery update failed.",
          );
        }
      }

      setSelectedUserIds([]);
      setPackageQuantities({});

      if (onPackagesDelivered) {
        onPackagesDelivered(totalPackages);
      }
    } catch (deliveryError) {
      console.error("Error delivering selected packages:", deliveryError);
      const errorDetail = deliveryError?.message || String(deliveryError);
      setError(`Unable to deliver packages. ${errorDetail}`);
    } finally {
      setDeliveringUserId("");
    }
  };

  const getCustomerBackgroundColor = (user) => {
    const status = (userDetails[user.id]?.status || user.status || "")
      .trim()
      .toLowerCase();

    if (status === "trial") return "#fff6bf";

    if (status === "active" || status === "member") {
      const details = userDetails[user.id];
      const endsAt = details?.subscriptionEndsAt;
      // If we have user details, verify the subscription hasn't expired
      if (details && endsAt) {
        const endDate =
          typeof endsAt.toDate === "function"
            ? endsAt.toDate()
            : endsAt.seconds
              ? new Date(endsAt.seconds * 1000)
              : new Date(endsAt);
        if (endDate.getTime() > Date.now()) return "#d4edda";
      } else if (!details) {
        // No user details loaded yet — trust the packageCounts status
        return "#d4edda";
      }
      // Subscription expired or never had one — treat like trial
      return "#fff6bf";
    }

    return "#ffd9d9";
  };

  const getCustomerStatusLabel = (user) => {
    const status = (userDetails[user.id]?.status || user.status || "")
      .trim()
      .toLowerCase();

    if (status === "trial") return "Trial / renewal";
    if (status === "active" || status === "member") {
      return getCustomerBackgroundColor(user) === "#d4edda"
        ? "Active subscription"
        : "Trial / renewal";
    }
    return "Payment required";
  };

  const toggleSelection = (userId) => {
    setSelectedUserIds((current) =>
      current.includes(userId)
        ? current.filter((id) => id !== userId)
        : [...current, userId],
    );
  };

  const updatePackageQuantity = (userId, value) => {
    setPackageQuantities((current) => ({
      ...current,
      [userId]: value,
    }));
  };

  const finalizePackageQuantity = (userId) => {
    const quantity = packageQuantities[userId];
    if (
      quantity !== undefined &&
      (quantity === "" || isNaN(quantity) || quantity < 1)
    ) {
      setPackageQuantities((current) => ({
        ...current,
        [userId]: "1",
      }));
    }
  };

  const getNormalizedPackageQuantity = (userId) => {
    const user = users.find((u) => u.id === userId);
    const maxQuantity = user?.packageCount || 0;
    const raw = packageQuantities[userId];
    const quantity = raw !== undefined ? Number(raw) : maxQuantity;
    return Math.min(Math.max(1, quantity), maxQuantity);
  };

  return (
    <div style={{ padding: "24px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "end", gap: 10, marginBottom: 16 }}>
        <div>
          <div style={{ fontSize: 11, color: "#9a7412", letterSpacing: 1.2, textTransform: "uppercase", fontWeight: 800 }}>Package management</div>
          <h2 style={{ margin: "6px 0 0", color: "#172033", fontSize: "clamp(20px, 3vw, 25px)", letterSpacing: "-.4px" }}>Packages Checked In</h2>
          <p style={{ margin: "5px 0 0", color: "#667085", fontSize: 13 }}>Review packages by customer and mark pickups as delivered.</p>
        </div>
        <span style={{ padding: "7px 11px", borderRadius: 999, background: "#f2f5f9", color: "#475467", fontSize: 12, fontWeight: 700 }}>{users.length} {users.length === 1 ? "customer" : "customers"} with packages</span>
      </div>

      <div
        style={{
          display: "flex",
          flexWrap: "nowrap",
          alignItems: "center",
          gap: 8,
          marginBottom: 16,
          overflowX: "auto",
          WebkitOverflowScrolling: "touch",
          paddingBottom: 2,
        }}
      >
        <button
          type="button"
          onClick={() => setSortBy("name")}
          style={{
            flex: "0 0 auto",
            whiteSpace: "nowrap",
            padding: "10px 16px",
            fontSize: 13,
            fontWeight: 700,
            borderRadius: 10,
            border: "1px solid #d0d5dd",
            cursor: "pointer",
            background: sortBy === "name" ? "#172033" : "#fff",
            color: sortBy === "name" ? "#fff" : "#344054",
          }}
        >
          Sort by Name
        </button>
        <button
          type="button"
          onClick={() => setSortBy("packageCount")}
          style={{
            flex: "0 0 auto",
            whiteSpace: "nowrap",
            padding: "10px 16px",
            fontSize: 13,
            fontWeight: 700,
            borderRadius: 10,
            border: "1px solid #d0d5dd",
            cursor: "pointer",
            background: sortBy === "packageCount" ? "#172033" : "#fff",
            color: sortBy === "packageCount" ? "#fff" : "#344054",
          }}
        >
          Sort by Packages
        </button>
        <button
          type="button"
          onClick={() => handleDeliverSelected()}
          disabled={selectedUserIds.length === 0 || deliveringUserId}
          style={{
            flex: "0 0 auto",
            whiteSpace: "nowrap",
            padding: "10px 16px",
            background: selectedUserIds.length === 0 ? "#e4e7ec" : "#1557d6",
            color: selectedUserIds.length === 0 ? "#667085" : "white",
            border: "none",
            borderRadius: 10,
            fontWeight: 700,
            fontSize: 13,
            cursor: selectedUserIds.length === 0 ? "not-allowed" : "pointer",
          }}
        >
          {deliveringUserId
            ? "Delivering..."
            : `Mark Selected as Delivered (${selectedUserIds.length})`}
        </button>
      </div>

      <PartnerStatusLegend />

      {loading ? (
        <p>Loading...</p>
      ) : error ? (
        <p>{error}</p>
      ) : users.length === 0 ? (
        <p>
          No customers currently have packages checked in at this partner
          location.
        </p>
      ) : (
        <div
          style={{
            overflowX: "auto",
            border: "1px solid #e4e7ec",
            borderRadius: 8,
          }}
        >
          <table
            style={{
              width: "100%",
              minWidth: 620,
              borderCollapse: "collapse",
              tableLayout: "fixed",
              fontSize: 12,
              textAlign: "left",
            }}
          >
            <thead>
              <tr style={{ background: "#f2f4f7", color: "#475467" }}>
                {[
                  ["Customer", "34%"],
                  ["Status", "24%"],
                  ["Waiting", "12%"],
                  ["Deliver now", "20%"],
                  ["Select", "10%"],
                ].map(([label, width]) => (
                  <th
                    key={label}
                    scope="col"
                    style={{
                      width,
                      padding: "7px 8px",
                      fontSize: 10,
                      fontWeight: 700,
                      letterSpacing: 0.4,
                      textTransform: "uppercase",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedUsers.map((user) => {
                const statusLabel = getCustomerStatusLabel(user);
                const statusColor =
                  statusLabel === "Active subscription"
                    ? "#0f5132"
                    : statusLabel === "Payment required"
                      ? "#842029"
                      : "#856404";
                const expanded = expandedUserIds.includes(user.id);
                const details = userDetails[user.id] || {};
                const address = [
                  details.streetAddress,
                  details.city,
                  details.state,
                  details.zipCode,
                ]
                  .filter(Boolean)
                  .join(", ");

                return (
                  <React.Fragment key={user.id}>
                    <tr
                      style={{
                        background: getCustomerBackgroundColor(user),
                        borderBottom: "1px solid rgba(23,32,51,.10)",
                      }}
                    >
                      <td style={{ padding: "6px 8px", overflow: "hidden" }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 7,
                            minWidth: 0,
                          }}
                        >
                          <strong
                            style={{
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {user.name || "Unnamed user"}
                          </strong>
                          <button
                            type="button"
                            onClick={() => toggleExpanded(user.id)}
                            style={{
                              padding: 0,
                              border: "none",
                              background: "none",
                              color: "#1557d6",
                              cursor: "pointer",
                              textDecoration: "underline",
                              fontSize: 11,
                              whiteSpace: "nowrap",
                            }}
                          >
                            {expanded ? "Hide" : "Info"}
                          </button>
                        </div>
                      </td>
                      <td style={{ padding: "6px 8px" }}>
                        <span
                          style={{
                            color: statusColor,
                            fontSize: 11,
                            fontWeight: 700,
                            whiteSpace: "nowrap",
                          }}
                        >
                          {statusLabel}
                        </span>
                      </td>
                      <td
                        style={{
                          padding: "6px 8px",
                          fontVariantNumeric: "tabular-nums",
                          textAlign: "center",
                        }}
                      >
                        {user.packageCount || 0}
                      </td>
                      <td style={{ padding: "6px 8px", textAlign: "center" }}>
                        <input
                          type="number"
                          min="1"
                          max={user.packageCount || 0}
                          step="1"
                          value={
                            packageQuantities[user.id] ??
                            String(user.packageCount || 1)
                          }
                          onChange={(event) =>
                            updatePackageQuantity(user.id, event.target.value)
                          }
                          onBlur={() => finalizePackageQuantity(user.id)}
                          style={{
                            width: 52,
                            padding: "3px 5px",
                            border: "1px solid #cbd5e1",
                            borderRadius: 4,
                            MozAppearance: "textfield",
                            WebkitAppearance: "none",
                            appearance: "none",
                          }}
                          aria-label={`Packages to deliver now for ${user.name || "user"}`}
                        />
                      </td>
                      <td style={{ padding: "6px 8px", textAlign: "center" }}>
                        <input
                          type="checkbox"
                          checked={selectedUserIds.includes(user.id)}
                          onChange={() => toggleSelection(user.id)}
                          aria-label={`Select ${user.name || "user"} for delivery`}
                        />
                      </td>
                    </tr>
                    {expanded && (
                      <tr>
                        <td
                          colSpan={5}
                          style={{
                            padding: "8px 10px",
                            borderBottom: "1px solid #e4e7ec",
                            background: "#fff",
                          }}
                        >
                          <div
                            style={{
                              display: "grid",
                              gridTemplateColumns:
                                "repeat(auto-fit, minmax(170px, 1fr))",
                              gap: "4px 12px",
                              fontSize: 11,
                              color: "#475467",
                            }}
                          >
                            <div>
                              <strong>Status:</strong>{" "}
                              {details.status || user.status || "loading..."}
                            </div>
                            <div>
                              <strong>Email:</strong>{" "}
                              {details.email || user.email || "No email"}
                            </div>
                            <div>
                              <strong>Phone:</strong>{" "}
                              {details.phoneNumber || "—"}
                            </div>
                            <div>
                              <strong>Address:</strong> {address || "—"}
                            </div>
                            <div>
                              <strong>User ID:</strong> {user.id}
                            </div>
                          </div>

                          <div style={{ marginTop: 8 }}>
                            <div
                              style={{
                                marginBottom: 4,
                                color: "#475467",
                                fontSize: 10,
                                fontWeight: 700,
                                letterSpacing: 0.5,
                                textTransform: "uppercase",
                              }}
                            >
                              Activity
                            </div>
                            {userActivityLog[user.id] === undefined ? (
                              <span style={{ fontSize: 11, color: "#667085" }}>
                                Loading...
                              </span>
                            ) : userActivityLog[user.id].length === 0 ? (
                              <span style={{ fontSize: 11, color: "#667085" }}>
                                No activity yet.
                              </span>
                            ) : (
                              <div style={{ maxHeight: 150, overflowY: "auto" }}>
                                <table
                                  style={{
                                    width: "100%",
                                    borderCollapse: "collapse",
                                    fontSize: 11,
                                    textAlign: "left",
                                  }}
                                >
                                  <thead>
                                    <tr style={{ background: "#f8fafc" }}>
                                      <th scope="col" style={{ padding: "4px 6px" }}>
                                        Activity
                                      </th>
                                      <th scope="col" style={{ padding: "4px 6px" }}>
                                        Packages
                                      </th>
                                      <th scope="col" style={{ padding: "4px 6px" }}>
                                        Date
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {userActivityLog[user.id].map((entry) => {
                                      const ts = entry.timestamp?.toDate
                                        ? entry.timestamp.toDate()
                                        : new Date(entry.timestamp);
                                      const label =
                                        entry.type === "check-in"
                                          ? "Check In"
                                          : entry.type === "delivery"
                                            ? "Delivered"
                                            : entry.type === "subscription"
                                              ? "Subscribed"
                                              : entry.type;
                                      return (
                                        <tr
                                          key={entry.id}
                                          style={{
                                            borderTop: "1px solid #f0f2f5",
                                          }}
                                        >
                                          <td
                                            style={{
                                              padding: "4px 6px",
                                              fontWeight: 600,
                                            }}
                                          >
                                            {label}
                                          </td>
                                          <td
                                            style={{
                                              padding: "4px 6px",
                                              color: "#667085",
                                            }}
                                          >
                                            {entry.packageCount ?? "—"}
                                          </td>
                                          <td
                                            style={{
                                              padding: "4px 6px",
                                              color: "#667085",
                                              whiteSpace: "nowrap",
                                            }}
                                          >
                                            {ts.toLocaleDateString("en-US", {
                                              month: "short",
                                              day: "numeric",
                                            })}{" "}
                                            {ts.toLocaleTimeString("en-US", {
                                              hour: "2-digit",
                                              minute: "2-digit",
                                            })}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default CustomerList;
