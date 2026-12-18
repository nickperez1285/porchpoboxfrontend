import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  onAuthStateChanged,
  signInWithPopup,
  GoogleAuthProvider,
} from "firebase/auth";
import { doc, setDoc, getDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../firebase";
import { getApiUrl } from "../config/api";
import {
  isPasswordValid,
  passwordRequirementsText,
} from "../utils/passwordValidation";
import StoreHoursScrollPicker, {
  DEFAULT_STORE_HOURS,
} from "./StoreHoursScrollPicker";
import { RegPage, RegField, RegAlert } from "./RegFormPrimitives";
import Seo from "./Seo";
import { lookupAccountType } from "../utils/accountType";

const PartnerRegister = () => {
  const navigate = useNavigate();
  const [businessName, setBusinessName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [email, setEmail] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [zipCode, setZipCode] = useState("");
  const [storeHours, setStoreHours] = useState(DEFAULT_STORE_HOURS);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [wasReferred, setWasReferred] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPhoneInfo, setShowPhoneInfo] = useState(false);
  const [signedInUser, setSignedInUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [confirmPasswordTouched, setConfirmPasswordTouched] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setAuthReady(false);
      setSignedInUser(currentUser);
      if (currentUser?.email) {
        setEmail(currentUser.email);
      }

      try {
        if (currentUser) {
          const partnerDoc = await getDoc(doc(db, "partners", currentUser.uid));
          if (partnerDoc.exists()) {
            navigate(partnerDoc.data().approved ? "/partner" : "/partner/pending");
            return;
          }

          const customerDoc = await getDoc(doc(db, "users", currentUser.uid));
          if (customerDoc.exists()) {
            await signOut(auth);
            setSignedInUser(null);
            setEmail("");
            setError(
              "This email already has a customer account. Use the shared account login instead.",
            );
            return;
          }

          const accountType = await lookupAccountType(currentUser.email || "");
          if (accountType !== "unknown") {
            const accountLabel =
              accountType === "admin" ? "an admin" : `a ${accountType}`;
            await signOut(auth);
            setSignedInUser(null);
            setEmail("");
            setError(
              accountType === "conflict"
                ? "This email has conflicting account profiles. Please contact support."
                : accountType === "partner" &&
                    currentUser.providerData?.some(
                      (provider) => provider.providerId === "google.com",
                    )
                  ? "This email already has a partner account. Return to the shared account login and choose the Google account originally used for that account."
                  : `This email already has ${accountLabel} account. Use the shared account login instead.`,
            );
          }
        }
      } catch (authError) {
        console.error("Unable to verify partner signup account:", authError);
        setError(
          "Unable to verify this email's account type. Please try again.",
        );
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, [navigate]);

  const validate = () => {
    if (!firstName.trim() || !lastName.trim())
      return "Please enter your first and last name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return "Please enter a valid email address.";
    if (!/^\d{10}$/.test(phoneNumber.replace(/\D/g, "")))
      return "Phone number must have 10 digits.";
    if (!/^[A-Za-z]{2}$/.test(state.trim()))
      return "State must be a 2-letter abbreviation (e.g. CA).";
    if (!/^\d{5}$/.test(zipCode.trim()))
      return "ZIP code must be exactly 5 digits.";
    return "";
  };

  const passwordMissingRequirements = [
    password.length < 8 ? "at least 8 characters" : "",
    !/[A-Z]/.test(password) ? "an uppercase letter" : "",
    !/[a-z]/.test(password) ? "a lowercase letter" : "",
    !/[0-9]/.test(password) ? "a number" : "",
    !/[^A-Za-z0-9]/.test(password) ? "a symbol" : "",
  ].filter(Boolean);

  const handleGoogleSignUp = async () => {
    setLoading(true);
    setError("");

    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters?.({ prompt: "select_account" });
      const { user } = await signInWithPopup(auth, provider);

      if (!user.email) {
        await signOut(auth);
        setError("Google did not provide an email address. Please try another account.");
        return;
      }

      const nameParts = user.displayName?.trim().split(/\s+/).filter(Boolean) || [];
      setSignedInUser(user);
      setEmail(user.email);
      setFirstName((current) => current || nameParts[0] || "");
      setLastName((current) => current || nameParts.slice(1).join(" "));
    } catch (authError) {
      console.error("Google partner signup failed:", authError);
      if (authError.code === "auth/popup-closed-by-user") {
        setError("Google sign-up was cancelled. Please try again.");
      } else if (
        authError.code === "auth/account-exists-with-different-credential" ||
        authError.code === "auth/email-already-in-use"
      ) {
        setError(
          "This email already has a Porch P.O. Box account. Use the shared account login to access it.",
        );
      } else {
        setError(
          authError.message || "Unable to sign up with Google. Please try again.",
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const showPasswordError =
    !signedInUser &&
    passwordTouched &&
    password.length > 0 &&
    passwordMissingRequirements.length > 0;
  const showConfirmPasswordError =
    !signedInUser &&
    confirmPasswordTouched &&
    confirmPassword.length > 0 &&
    password !== confirmPassword;

  const handleRegister = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      setLoading(false);
      return;
    }

    if (!termsAccepted) {
      setError(
        "You must agree to the terms and conditions before creating an account.",
      );
      setLoading(false);
      return;
    }

    if (
      signedInUser &&
      email.trim().toLowerCase() !== signedInUser.email?.toLowerCase()
    ) {
      setError("Email must match your signed-in Google account.");
      setLoading(false);
      return;
    }

    if (!signedInUser && !isPasswordValid(password)) {
      setError(passwordRequirementsText);
      setLoading(false);
      return;
    }

    if (!signedInUser && password !== confirmPassword) {
      setError("Passwords do not match.");
      setLoading(false);
      return;
    }

    try {
      const accountType = await lookupAccountType(email);
      if (accountType !== "unknown") {
        const accountLabel =
          accountType === "admin" ? "an admin" : `a ${accountType}`;
        setError(
          accountType === "conflict"
            ? "This email has conflicting account profiles. Please contact support."
            : `This email already has ${accountLabel} account. Sign in through the shared account page instead; if you use Google, choose the Google account originally linked to it.`,
        );
        setLoading(false);
        return;
      }

      let user = signedInUser;

      if (!user) {
        const userCredential = await createUserWithEmailAndPassword(
          auth,
          email,
          password,
        );
        user = userCredential.user;

        await updateProfile(user, {
          displayName: businessName,
        });
      } else {
        await updateProfile(user, {
          displayName: businessName,
        });
      }

      await setDoc(doc(db, "partners", user.uid), {
        businessName,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phoneNumber,
        email,
        streetAddress,
        city,
        state,
        zipCode,
        storeHours,
        approved: false,
        status: "pending",
        referredBy:
          wasReferred === "yes" ? referralCode.trim().toUpperCase() : "",
        termsAccepted: true,
        termsAcceptedAt: serverTimestamp(),
        termsVersion: "2026-04-28-partner-v1",
        createdAt: serverTimestamp(),
      });

      try {
        const idToken = await user.getIdToken();
        const notificationResponse = await fetch(
          getApiUrl("/api/notifications/vendor-registration"),
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              businessName,
              email,
              phoneNumber,
              streetAddress,
              city,
              state,
              zipCode,
            }),
          },
        );

        if (!notificationResponse.ok) {
          const errorBody = await notificationResponse.json().catch(() => null);
          throw new Error(
            errorBody?.message || "Partner notification email failed.",
          );
        }
      } catch (emailError) {
        console.warn(
          "Partner notification email failed (non-blocking):",
          emailError,
        );
      }

      navigate("/partner/pending");
    } catch (err) {
      console.error(err);
      setError(err.code === "auth/email-already-in-use" ? "This email already has a Porch P.O. Box account. Sign in with that email, or use a different email address for a separate account." : err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Seo
        title="Become a Package Receiving Partner"
        description="Register your business as a Porch P.O. Box package receiving partner and earn from secure package delivery in your community."
        keywords="package receiving partner registration, secure package delivery, earn money with packages, stop porch pirates, Porch P.O. Box"
        path="/apply"
      />
      <RegPage
        title="Become a partner"
        subtitle={
          signedInUser
            ? "You're signed in with Google. Complete your details to apply."
            : (
  <>
    Apply here to become a Porch P.O. Box partner! Sign up is free and takes just a few minutes. Once approved, you'll be able to start receiving packages for your community.More details {" "}
    <Link to="https://www.porchpobox.com/become-a-partner">  here</Link>
  </>
)
        }
      >
      {!authReady ? (
        <p style={{ color: "#667085" }}>Loading...</p>
      ) : (
      <>
      {!signedInUser && (
        <div style={{ marginBottom: 20 }}>
          <p className="reg-hint">
            Google will fill in your contact name and email. Provide your
            business name, phone, location, and hours below.
          </p>
          <button
            type="button"
            className="reg-btn-google"
            onClick={handleGoogleSignUp}
            disabled={loading}
            style={{
              width: "100%",
              padding: "14px 16px",
              marginBottom: 12,
              backgroundColor: "#fff",
              border: "1px solid #ddd",
              borderRadius: 12,
              fontSize: 15,
              fontWeight: 500,
              cursor: loading ? "not-allowed" : "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              opacity: loading ? 0.6 : 1,
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            Sign up with Google
          </button>
          <p className="reg-hint">or apply with email</p>
        </div>
      )}
      <form className="reg-form" onSubmit={handleRegister} noValidate>
        <div
          style={{
            fontSize: 11,
            fontWeight: 800,
            color: "#d4af37",
            textTransform: "uppercase",
            letterSpacing: 1.2,
            marginBottom: 16,
            borderBottom: "1px solid #f0f0f0",
            paddingBottom: 8,
          }}
        >
{/* Partner Registration */}
        </div>
        <RegField
          id="vendor-business"
          label="Name of Business , Apartment,  or General Location "
          type="text"
          value={businessName}
          onChange={(e) => setBusinessName(e.target.value)}
          required
          autoComplete="organization"
          placeholder="Name you want the community you serve to identify you by "
        />
        <p className="reg-section-label">Partner contact name</p>
        <div className="reg-row-2">
          <RegField
            id="vendor-first-name"
            label="First name"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            required
            autoComplete="given-name"
          />
          <RegField
            id="vendor-last-name"
            label="Last name"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            required
            autoComplete="family-name"
          />
        </div>
        <div className="reg-field-container">
          <label htmlFor="vendor-phone" className="reg-field-label">
            Business phone{" "}
            <button
              type="button"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: 18,
                height: 18,
                borderRadius: "50%",
                border: "1.5px solid #667085",
                color: "#667085",
                background: "transparent",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
                marginLeft: 4,
                padding: 0,
                lineHeight: 1,
              }}
              onClick={() => setShowPhoneInfo((p) => !p)}
              aria-expanded={showPhoneInfo}
              aria-label="Phone number help"
            >
              <span aria-hidden="true">?</span>
            </button>
          </label>
          {showPhoneInfo && (
            <div
              style={{
                background: "#fefcf5",
                border: "1px solid #d4af37",
                borderRadius: 10,
                padding: "10px 14px",
                fontSize: 13,
                color: "#444",
                marginBottom: 8,
                lineHeight: 1.5,
              }}
            >
              If you don't want to use your personal number, you can get a free
              one using{" "}
              <a
                href="https://voice.google.com"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "#1557d6", fontWeight: 600 }}
              >
                Google Voice
              </a>
              .
            </div>
          )}
          <input
            id="vendor-phone"
            name="vendor-phone"
            type="tel"
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
            required
            autoComplete="tel"
            placeholder="(555) 555-0100"
            className="reg-field-input"
          />
        </div>
        <RegField
          id="vendor-email"
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          placeholder="contact@yourbusiness.com"
          disabled={Boolean(signedInUser)}
        />

        <div
          style={{
            fontSize: 11,
            fontWeight: 800,
            color: "#d4af37",
            textTransform: "uppercase",
            letterSpacing: 1.2,
            marginTop: 32,
            marginBottom: 16,
            borderBottom: "1px solid #f0f0f0",
            paddingBottom: 8,
          }}
        >
          Physical Location Where You Can Accept Packages 
        </div>
        <RegField
          id="vendor-street"
          label="Street address"
          type="text"
          value={streetAddress}
          onChange={(e) => setStreetAddress(e.target.value)}
          required
          autoComplete="street-address"
        />
        <RegField
          id="vendor-city"
          label="City"
          type="text"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          required
          autoComplete="address-level2"
        />
        <div className="reg-row-2">
          <RegField
            id="vendor-state"
            label="State"
            type="text"
            value={state}
            onChange={(e) => setState(e.target.value.toUpperCase())}
            required
            autoComplete="address-level1"
            placeholder="ST"
            maxLength={2}
          />
          <RegField
            id="vendor-zip"
            label="ZIP code"
            type="text"
            value={zipCode}
            onChange={(e) => setZipCode(e.target.value.replace(/\D/g, ""))}
            required
            autoComplete="postal-code"
            maxLength={5}
          />
        </div>

        <StoreHoursScrollPicker value={storeHours} onChange={setStoreHours} />

        <div
          style={{
            fontSize: 11,
            fontWeight: 800,
            color: "#d4af37",
            textTransform: "uppercase",
            letterSpacing: 1.2,
            marginTop: 32,
            marginBottom: 16,
            borderBottom: "1px solid #f0f0f0",
            paddingBottom: 8,
          }}
        >
          Referral Info
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10,
            marginBottom: 8,
          }}
        >
          <label style={{ fontSize: 14, color: "#444" }}>
            Were you referred by someone?
          </label>
          <div style={{ display: "flex", gap: 16 }}>
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                cursor: "pointer",
                fontSize: 14,
              }}
            >
              <input
                type="radio"
                name="wasReferred"
                value="yes"
                checked={wasReferred === "yes"}
                onChange={() => setWasReferred("yes")}
              />
              Yes
            </label>
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                cursor: "pointer",
                fontSize: 14,
              }}
            >
              <input
                type="radio"
                name="wasReferred"
                value="no"
                checked={wasReferred === "no"}
                onChange={() => {
                  setWasReferred("no");
                  setReferralCode("");
                }}
              />
              No
            </label>
          </div>
          {wasReferred === "yes" && (
            <RegField
              id="referral-code"
              label="Referral Code"
              type="text"
              value={referralCode}
              onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
              placeholder="e.g. JA120525"
              autoComplete="off"
              maxLength={10}
            />
          )}
        </div>

        {!signedInUser && (
          <>
        <div
          style={{
            fontSize: 11,
            fontWeight: 800,
            color: "#d4af37",
            textTransform: "uppercase",
            letterSpacing: 1.2,
            marginTop: 32,
            marginBottom: 16,
            borderBottom: "1px solid #f0f0f0",
            paddingBottom: 8,
          }}
        >
          Security
        </div>
        <RegField
          id="vendor-password"
          label="Password"
          type="password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setPasswordTouched(true);
          }}
          required
          autoComplete="new-password"
        />
        {showPasswordError && (
          <div className="password-live-error" role="alert">
            Password needs {passwordMissingRequirements.join(", ")}.
          </div>
        )}
        <RegField
          id="vendor-confirm-password"
          label="Confirm password"
          type="password"
          value={confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            setConfirmPasswordTouched(true);
          }}
          required
          autoComplete="new-password"
        />
        {showConfirmPasswordError && (
          <div className="password-live-error" role="alert">
            Passwords do not match.
          </div>
        )}

        <p
          style={{
            fontSize: 12,
            color: "#667085",
            marginBottom: 12,
            lineHeight: 1.4,
          }}
        >
          {passwordRequirementsText}
        </p>
          </>
        )}
        <p style={{ fontSize: 13, marginBottom: 16 }}>
          Review terms:{" "}
          <Link to="/terms/partner">Partner Terms and Conditions</Link>
        </p>
        <label
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            fontSize: 14,
            cursor: "pointer",
            marginBottom: 24,
          }}
          htmlFor="vendor-register-terms-agree"
        >
          <input
            id="vendor-register-terms-agree"
            type="checkbox"
            checked={termsAccepted}
            onChange={(e) => setTermsAccepted(e.target.checked)}
            required
          />
          <span>I agree to the terms and conditions.</span>
        </label>

        <RegAlert variant="error">{error}</RegAlert>

        <div className="reg-actions">
          <button
            type="submit"
            disabled={loading}
            style={{
              width: "100%",
              padding: "16px",
              background: "#121212",
              color: "#fff",
              border: "none",
              borderRadius: 12,
              fontWeight: 700,
              fontSize: 16,
              cursor: loading ? "not-allowed" : "pointer",
              boxShadow: "0 4px 12px rgba(0,0,0,0.15)",
              transition: "transform 0.1s",
            }}
          >
            {loading ? "Creating partner…" : "Submit application"}
          </button>
        </div>
      </form>
      </>
      )}
    </RegPage>
    </>
  );
};

export default PartnerRegister;
