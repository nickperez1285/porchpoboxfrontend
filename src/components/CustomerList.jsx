import React, { useEffect, useState, useMemo } from "react";
import { db } from "../firebase";
import PartnerStatusLegend from "./PartnerStatusLegend";
import { apiPost } from "../utils/apiClient";
import "./CustomerList.css";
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
            pickupRequestStatus:
              d.data().pickupRequestStatus || null,
            pickupRequestedAt: d.data().pickupRequestedAt || null,
            pickupTime: d.data().pickupTime || "",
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

  const getCustomerPaymentStatus = (user) => {
    const status = (userDetails[user.id]?.status || user.status || "")
      .trim()
      .toLowerCase();

    if (status === "trial") {
      return {
        key: "renewal",
        label: "Trial / renewal",
        color: "#8a5b00",
        background: "#fff4ce",
        border: "#e7b84b",
      };
    }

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
        if (endDate.getTime() > Date.now()) {
          return {
            key: "active",
            label: "Active subscription",
            color: "#176b3a",
            background: "#e9f7ee",
            border: "#4b9b69",
          };
        }
      } else if (!details) {
        // No user details loaded yet — trust the packageCounts status
        return {
          key: "active",
          label: "Active subscription",
          color: "#176b3a",
          background: "#e9f7ee",
          border: "#4b9b69",
        };
      }
      // Subscription expired or never had one — treat like trial
      return {
        key: "renewal",
        label: "Trial / renewal",
        color: "#8a5b00",
        background: "#fff4ce",
        border: "#e7b84b",
      };
    }

    return {
      key: "payment",
      label: "Payment required",
      color: "#b42318",
      background: "#fff0ee",
      border: "#e28b84",
    };
  };

  const getNormalizedPackageQuantity = (userId) => {
    const user = users.find((u) => u.id === userId);
    const maxQuantity = user?.packageCount || 0;
    const raw = packageQuantities[userId];
    const quantity = raw !== undefined && raw !== "" ? Number(raw) : maxQuantity;
    return Number.isFinite(quantity)
      ? Math.min(Math.max(1, Math.floor(quantity)), maxQuantity)
      : maxQuantity;
  };
  const selectedCustomers = users.filter((user) =>
    selectedUserIds.includes(user.id),
  );
  const allCustomersSelected =
    users.length > 0 && selectedCustomers.length === users.length;

  const toggleCustomerSelection = (userId) => {
    if (selectedUserIds.includes(userId)) {
      setSelectedUserIds((prev) => prev.filter((id) => id !== userId));
      setPackageQuantities((prev) => {
        const next = { ...prev };
        delete next[userId];
        return next;
      });
      return;
    }

    setSelectedUserIds((prev) => [...prev, userId]);
  };

  return (
    <div className="customer-list">
      <div className="customer-list__header">
        <div>
          <div style={{ fontSize: 11, color: "#9a7412", letterSpacing: 1.2, textTransform: "uppercase", fontWeight: 800 }}>Package management</div>
          <h2 style={{ margin: "6px 0 0", color: "#172033", fontSize: "clamp(20px, 3vw, 25px)", letterSpacing: "-.4px" }}>Packages Checked In</h2>
          <p style={{ margin: "5px 0 0", color: "#667085", fontSize: 13 }}>Review packages by customer and mark pickups as delivered.</p>
        </div>
        <span className="customer-list__count">
          {users.reduce(
            (total, customer) => total + customer.packageCount,
            0,
          )}{" "}
          {users.reduce(
            (total, customer) => total + customer.packageCount,
            0,
          ) === 1
            ? "package"
            : "packages"}{" "}
          waiting across {users.length}{" "}
          {users.length === 1 ? "customer" : "customers"}
        </span>
      </div>

      <div className="customer-list__check-in-action">
        <a
          href="/partner/package-check-in"
          className="customer-list__check-in-button"
        >
          <span aria-hidden="true">＋</span>
          Check In Packages
        </a>
      </div>

      <div
        className="customer-list__toolbar"
        style={{
          marginBottom: 16,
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
          onClick={() =>
            setSelectedUserIds(
              allCustomersSelected ? [] : users.map((user) => user.id),
            )
          }
          disabled={Boolean(deliveringUserId)}
          style={{
            flex: "0 0 auto",
            whiteSpace: "nowrap",
            padding: "10px 16px",
            fontSize: 13,
            fontWeight: 700,
            borderRadius: 10,
            border: "1px solid #d0d5dd",
            cursor: deliveringUserId ? "not-allowed" : "pointer",
            background: "#fff",
            color: "#344054",
          }}
        >
          {allCustomersSelected ? "Clear selection" : "Select all customers"}
        </button>
        <button
          type="button"
          onClick={() => handleDeliverSelected()}
          disabled={selectedCustomers.length === 0 || deliveringUserId}
          style={{
            flex: "0 0 auto",
            whiteSpace: "nowrap",
            padding: "10px 16px",
            background: selectedCustomers.length === 0 ? "#e4e7ec" : "#1557d6",
            color: selectedCustomers.length === 0 ? "#667085" : "white",
            border: "none",
            borderRadius: 10,
            fontWeight: 700,
            fontSize: 13,
            cursor: selectedCustomers.length === 0 ? "not-allowed" : "pointer",
          }}
        >
          {deliveringUserId
            ? "Delivering..."
            : `Mark Selected as Picked Up (${selectedCustomers.length})`}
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
        <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {sortedUsers.map((user) => {
            const paymentStatus = getCustomerPaymentStatus(user);
            const pickupRequested = user.pickupRequestStatus === "pending";
            return (
            <li
              key={user.id}
              className={`customer-list__package-card${
                pickupRequested ? " customer-list__package-card--pickup" : ""
              }`}
              style={{
                borderLeftColor: paymentStatus.border,
              }}
            >
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-start",
                  gap: 8,
                  minWidth: 170,
                }}
              >
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 9,
                    fontWeight: 700,
                    cursor: deliveringUserId ? "not-allowed" : "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={selectedUserIds.includes(user.id)}
                    disabled={Boolean(deliveringUserId)}
                    onChange={() => toggleCustomerSelection(user.id)}
                    aria-label={`Select ${user.name || "Unnamed user"}`}
                    style={{ width: 18, height: 18, accentColor: "#1557d6" }}
                  />
                  <span>
                    {selectedUserIds.includes(user.id)
                      ? "Selected"
                      : "Select customer"}
                  </span>
                </label>
                {pickupRequested && (
                  <span
                    role="status"
                    className="customer-list__pickup-badge"
                  >
                    Ready for pickup
                    {user.pickupTime ? ` at ${user.pickupTime}` : ""}
                  </span>
                )}
                {selectedUserIds.includes(user.id) ? (
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      color: "#475467",
                      fontSize: 12,
                    }}
                  >
                    Deliver
                    <input
                      type="number"
                      min="1"
                      max={user.packageCount}
                      step="1"
                      value={
                        packageQuantities[user.id] !== undefined
                          ? packageQuantities[user.id]
                          : user.packageCount
                      }
                      disabled={Boolean(deliveringUserId)}
                      onChange={(event) =>
                        setPackageQuantities((prev) => ({
                          ...prev,
                          [user.id]: event.target.value,
                        }))
                      }
                      onBlur={() =>
                        setPackageQuantities((prev) => ({
                          ...prev,
                          [user.id]: String(
                            getNormalizedPackageQuantity(user.id),
                          ),
                        }))
                      }
                      aria-label={`Packages to deliver for ${user.name || "Unnamed user"}`}
                      style={{
                        width: 58,
                        padding: "6px 5px",
                        border: "1px solid #d0d5dd",
                        borderRadius: 6,
                      }}
                    />
                    of {user.packageCount} package{user.packageCount === 1 ? "" : "s"}
                  </label>
                ) : (
                  <span style={{ color: "#475467", fontSize: 12 }}>
                    {user.packageCount} package{user.packageCount === 1 ? "" : "s"} waiting
                  </span>
                )}
              </div>
              <div style={{ flex: 1 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    marginBottom: 8,
                  }}
                >
                  <div className="customer-list__customer-heading">
                    <strong>{user.name || "Unnamed user"}</strong>
                    <span
                      className="customer-list__payment-badge"
                      style={{
                        color: paymentStatus.color,
                        background: paymentStatus.background,
                      }}
                    >
                      {paymentStatus.label}
                    </span>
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
                        fontSize: "0.9em",
                      }}
                    >
                      {expandedUserIds.includes(user.id) ? "Hide Info" : "Info"}
                    </button>
                  </div>
                </div>

                {expandedUserIds.includes(user.id) && (
                  <div style={{ marginTop: 12 }}>
                    <div>
                      Email:{" "}
                      {userDetails[user.id]?.email || user.email || "No email"}
                    </div>
                    <div>Phone: {userDetails[user.id]?.phoneNumber || "—"}</div>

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
                                  className="customer-list__activity-table"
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
                        </div>
                      )}
                    </div>
                  </li>
                );})}
        </ul>
      )}
    </div>
  );
};

export default CustomerList;
