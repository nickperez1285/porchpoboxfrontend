import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { getApiUrl } from "../config/api";
import PrefLocationModal from "./PrefLocationModal";

const PLAN_CONFIG = [
  {
    id: "monthly",
    label: "1 Month",
    price: "$30",
    description: " Get service  for 30 days",
  },
  {
    id: "semiannual",
    label: "6 Months",
    price: "$150",
    description: "Pay for 5 months and get a 6 month free",
  },
  {
    id: "yearly",
    label: "1 Year",
    price: "$300",
    description:
      "Pay for 10 months and get 2 months FREE for a full year of  access! ",
  },
];

const ProductList = ({ user, compact = false }) => {
  const [priceIds, setPriceIds] = useState(null);
  const [priceLoading, setPriceLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const url = getApiUrl("/api/stripe-config");
    fetch(url)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setPriceIds(data.priceIds);
      })
      .catch((err) => console.error("[stripe-config] Error:", err))
      .finally(() => {
        if (!cancelled) setPriceLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const plans = useMemo(
    () =>
      PLAN_CONFIG.map((plan) => ({
        ...plan,
        priceId: priceIds?.[plan.id] || "",
      })),
    [priceIds],
  );
  const [selectedPlanId, setSelectedPlanId] = useState("monthly");
  const [loadingPlanId, setLoadingPlanId] = useState("");
  const [error, setError] = useState("");
  const [showPrefModal, setShowPrefModal] = useState(false);

  const selectedPlan =
    plans.find((plan) => plan.id === selectedPlanId) || plans[0];

  const startCheckout = async () => {
    if (!user || !selectedPlan) return;

    setLoadingPlanId(selectedPlan.id);
    setError("");

    // Check if user has a preferred location set
    try {
      const userSnap = await getDoc(doc(db, "users", user.uid));
      if (
        !userSnap.exists() ||
        !userSnap.data().prefLocation ||
        userSnap.data().prefLocation.status === "pending"
      ) {
        setLoadingPlanId("");
        if (!userSnap.exists() || !userSnap.data().prefLocation) {
          setShowPrefModal(true);
        } else {
          setError("Your preferred location is still awaiting partner approval.");
        }
        return;
      }
    } catch (err) {
      console.error("Error checking prefLocation:", err);
    }

    await proceedToCheckout();
  };

  const proceedToCheckout = async () => {
    setLoadingPlanId(selectedPlan.id);
    setError("");

    const currentUser = auth.currentUser;
    if (!currentUser) {
      setError("You must be signed in to checkout.");
      setLoadingPlanId("");
      return;
    }

    if (!selectedPlan?.priceId) {
      setError("Pricing configuration not loaded. Try again.");
      setLoadingPlanId("");
      return;
    }

    try {
      // Use auth.currentUser directly to ensure body and token consistency
      const idToken = await currentUser.getIdToken();
      const response = await fetch(getApiUrl("/api/create-checkout-session"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          priceId: selectedPlan.priceId,
          isSubscription: true,
          userId: currentUser.uid,
          email: currentUser.email,
        }),
      });

      const responseText = await response.text();
      let payload = null;

      try {
        payload = responseText ? JSON.parse(responseText) : null;
      } catch (parseError) {
        payload = null;
      }

      if (!response.ok || !payload?.url) {
        throw new Error(
          payload?.message || responseText || "Unable to start checkout.",
        );
      }

      window.location.assign(payload.url);
    } catch (checkoutError) {
      console.error("Error starting checkout:", checkoutError);
      setError(checkoutError.message);
      setLoadingPlanId("");
    }
  };

  return (
    <div style={{ width: "100%" }}>
      {showPrefModal && user && (
        <PrefLocationModal
          user={user}
          onDone={(location) => {
            setShowPrefModal(false);
            if (location?.status === "accepted") {
              proceedToCheckout();
            } else if (location) {
              setError(
                "Your preferred location request was sent and is awaiting partner approval.",
              );
            }
          }}
          required
        />
      )}
      <div className={`otp-grid${compact ? " otp-grid--compact" : ""}`}>
        {plans.map((plan) => {
          const isSelected = plan.id === selectedPlanId;

          return (
            <button
              key={plan.id}
              type="button"
              onClick={() => setSelectedPlanId(plan.id)}
              className={`otp-plan${isSelected ? " otp-plan--selected" : ""}${
                compact ? " otp-plan--compact" : ""
              }`}
            >
              <div className="otp-plan__label">{plan.label}</div>
              <div className="otp-plan__price">{plan.price}</div>
              <div className="otp-plan__desc">{plan.description}</div>
              {plan.id === "yearly" && (
                <div className="otp-plan__badge">Best value</div>
              )}
            </button>
          );
        })}
      </div>
      <div className="otp-action">
        {user ? (
          <button
            type="button"
            className="btn btn-dark hover:btn-outline mp-btn mp-btn--dark"
            onClick={startCheckout}
            disabled={priceLoading || Boolean(loadingPlanId)}
          >
            {loadingPlanId
              ? "Starting sign up..."
              : `Sign Up For ${selectedPlan?.label || "Plan"}`}
          </button>
        ) : (
          <Link
            to="/login"
            className="btn btn-dark hover:btn-outline mp-btn mp-btn--dark"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              textDecoration: "none",
            }}
          >
            SIGN UP
          </Link>
        )}
        {error && <p className="otp-error">{error}</p>}
      </div>
    </div>
  );
};

export default ProductList;
