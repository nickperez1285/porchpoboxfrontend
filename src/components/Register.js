import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { apiPost } from "../utils/apiClient";
import { auth, db } from "../firebase";
import { getApiUrl } from "../config/api";
import {
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut,
  GoogleAuthProvider,
  updateProfile,
} from "firebase/auth";
import {
  doc,
  setDoc,
  serverTimestamp,
  getDoc,
  updateDoc,
} from "firebase/firestore";
import {
  isPasswordValid,
  passwordRequirementsText,
} from "../utils/passwordValidation";
import { lookupAccountType } from "../utils/accountType";
import { RegPage, RegField, RegAlert } from "./RegFormPrimitives";
import Seo from "./Seo";

const Register = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fromGoogle = searchParams.get("google") === "1";

  const [name, setName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [email, setEmail] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [zipCode, setZipCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const generateReferralCode = (fullName, userEmail) => {
    const namePrefix = (fullName || "")
      .replace(/\s+/g, "")
      .substring(0, 2)
      .toUpperCase();
    // Use the email-based fallback if the name prefix is unavailable
    if (!namePrefix && userEmail) {
      return userEmail.substring(0, 2).toUpperCase() + "26";
    }
    const prefix = namePrefix || "US";
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, "0");
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const yy = String(now.getFullYear()).slice(-2);
    return `${prefix}${dd}${mm}${yy}`;
  };

  const logSignup = async ({
    name: userName,
    email: userEmail,
    authProvider,
  }) => {
    try {
      await apiPost("/api/notifications/user-signup", {
        name: userName,
        email: userEmail,
        authProvider: authProvider || "email",
      });
    } catch (err) {
      console.error("Failed to log signup:", err);
    }
  };

  const sendWelcomeEmail = async ({
    name: userName,
    email: userEmail,
    authProvider,
  }) => {
    try {
      const welcomeResponse = await fetch(
        getApiUrl("/api/notifications/welcome"),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: userName,
            email: userEmail,
            authProvider: authProvider || "email",
          }),
        },
      );

      if (!welcomeResponse.ok) {
        const errorBody = await welcomeResponse.json().catch(() => null);
        console.error(
          "Welcome email failed:",
          errorBody?.message || `HTTP ${welcomeResponse.status}`,
        );
      }
    } catch (emailError) {
      console.error("Welcome email failed:", emailError);
    }
  };

  const handleGoogleSignIn = async () => {
    if (!termsAccepted) {
      setError(
        "You must agree to the terms and conditions before creating an account.",
      );
      return;
    }

    setLoading(true);
    setError("");

    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const user = result.user;
      const existingPartner = await getDoc(doc(db, "partners", user.uid));
      if (existingPartner.exists()) {
        navigate("/partner", { replace: true });
        return;
      }

      // Check if user profile already exists
      const userDocRef = doc(db, "users", user.uid);
      const userDocSnap = await getDoc(userDocRef);

      if (userDocSnap.exists()) {
        const existingUser = userDocSnap.data();
        if (existingUser.isAdmin === true) {
          navigate("/admin", { replace: true });
          return;
        }
        if (user.displayName && user.displayName !== userDocSnap.data().name) {
          await updateDoc(userDocRef, {
            name: user.displayName,
            nameLower: user.displayName.toLowerCase(),
          });
        }
        navigate("/profile", { replace: true });
        setLoading(false); // Ensure loading state is cleared

        return;
      }

      const accountType = await lookupAccountType(user.email);
      if (accountType !== "unknown") {
        const accountLabel =
          accountType === "admin" ? "an admin" : `a ${accountType}`;
        await signOut(auth);
        setError(
          accountType === "conflict"
            ? "This email has conflicting account profiles. Please contact support."
            : `This email already has ${accountLabel} account. Sign in through the shared account page to access it or link Google sign-in.`,
        );
        return;
      }

      // Create new user profile with Google information
      const displayName = user.displayName || "";

      await setDoc(userDocRef, {
        name: displayName,
        nameLower: displayName.toLowerCase(),
        email: user.email,
        phoneNumber: "",
        streetAddress: "",
        city: "",
        state: "",
        zipCode: "",
        authProvider: "google",
        status: "trial",
        packagesCheckedIn: 0,
        packagesDelivered: 0,
        subscribedAt: null,
        subscriptionEndsAt: null,
        referralCode: generateReferralCode(displayName, user.email),
        notificationsEnabled: true,
        termsAccepted: true,
        termsAcceptedAt: serverTimestamp(),
        termsVersion: "2026-04-28-user-v1",
        createdAt: serverTimestamp(),
      });

      sendWelcomeEmail({
        name: displayName,
        email: user.email,
        authProvider: "google",
      }).catch(console.error);
      logSignup({
        name: displayName,
        email: user.email,
        authProvider: "google",
      }).catch(console.error);

      navigate("/profile", { replace: true });
    } catch (err) {
      console.error("Google sign-in error:", err);

      if (err.code === "auth/popup-closed-by-user") {
        setError("Sign-in was cancelled. Please try again.");
      } else if (err.code === "auth/account-exists-with-different-credential") {
        setError(
          "An account with this email already exists. Use the shared account login and choose Google to link it after verifying your password.",
        );
      } else {
        setError(
          err.message || "Failed to sign in with Google. Please try again.",
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const validate = () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      return "Please enter a valid email address.";
    if (!/^\d{10}$/.test(phoneNumber.replace(/\D/g, "")))
      return "Phone number must have 10 digits.";
    if (!/^[A-Za-z]{2}$/.test(state.trim()))
      return "State must be a 2-letter abbreviation (e.g. CA).";
    if (!/^\d{5}$/.test(zipCode.trim()))
      return "ZIP code must be exactly 5 digits.";
    return "";
  };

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

    if (!isPasswordValid(password)) {
      setError(passwordRequirementsText);
      setLoading(false);
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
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

    try {
      const accountType = await lookupAccountType(email);
      if (accountType !== "unknown") {
        const accountLabel =
          accountType === "admin" ? "an admin" : `a ${accountType}`;
        setError(
          accountType === "conflict"
            ? "This email has conflicting account profiles. Please contact support."
            : `This email already has ${accountLabel} account. Sign in through the shared account page instead.`,
        );
        setLoading(false);
        return;
      }

      const userCredential = await createUserWithEmailAndPassword(
        auth,
        email,
        password,
      );

      const user = userCredential.user;

      await updateProfile(user, {
        displayName: name,
      });

      await setDoc(doc(db, "users", user.uid), {
        name: name,
        nameLower: name.toLowerCase(),
        phoneNumber: phoneNumber,
        email: email,
        streetAddress: streetAddress,
        city: city,
        state: state,
        zipCode: zipCode,
        status: "trial",
        packagesCheckedIn: 0,
        packagesDelivered: 0,
        subscribedAt: null,
        subscriptionEndsAt: null,
        referralCode: generateReferralCode(name, email),
        notificationsEnabled: true,
        termsAccepted: true,
        termsAcceptedAt: serverTimestamp(),
        termsVersion: "2026-04-28-user-v1",
        createdAt: serverTimestamp(),
      });

      sendWelcomeEmail({ name, email, authProvider: "email" }).catch(
        console.error,
      );
      logSignup({ name, email, authProvider: "email" }).catch(console.error);

      navigate("/profile", { replace: true });
    } catch (err) {
      console.error(err);
      setError(err.code === "auth/email-already-in-use" ? "This email already has a Porch P.O. Box account. Sign in with that email, or use a different email address for a separate account." : err.message);
    } finally {
      setLoading(false);
    }
  };

  const googleButtonStyle = {
    width: "100%",
    padding: "10px 16px",
    marginTop: "12px",
    backgroundColor: "#ffffff",
    border: "1px solid #dadce0",
    borderRadius: "4px",
    fontSize: "14px",
    fontWeight: "500",
    cursor: loading || !termsAccepted ? "not-allowed" : "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    opacity: loading || !termsAccepted ? 0.6 : 1,
    transition: "background-color 0.2s",
  };

  return (
    <>
      <Seo
        title="Create Account"
        description="Create a Porch P.O. Box account and start secure package receiving at trusted local pickup locations."
        keywords="package receiving sign up, secure package delivery, package pickup membership, stop porch pirates, Porch P.O. Box"
        path="/register"
      />
      <RegPage
        title="Sign Up"
        subtitle={
          fromGoogle ? "" : "Join Porch P.O. Box with your contact details and mailing address."
        }
      >
      {fromGoogle ? (
        <>
          <div
            style={{
              background: "#fff8e1",
              border: "1px solid #f0c040",
              borderRadius: 10,
              padding: "12px 16px",
              marginBottom: 16,
              fontSize: 14,
              color: "#7a5c00",
            }}
          >
            To complete registration, you must review and agree to the terms.
          </div>

          <div className="reg-google-signin-section">
            <p className="reg-hint">
              Review terms:{" "}
              <Link to="/terms/user">User Terms and Conditions</Link>
            </p>
            <label
              className="reg-terms-checkbox-row"
              htmlFor="register-terms-agree-google"
            >
              <input
                id="register-terms-agree-google"
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                required
              />
              <span>I agree to the terms and conditions.</span>
            </label>

            <button
              type="button"
              className="reg-btn-google"
              onClick={handleGoogleSignIn}
              disabled={loading || !termsAccepted}
              style={googleButtonStyle}
              onMouseEnter={(e) => {
                if (!loading && termsAccepted) {
                  e.target.style.backgroundColor = "#f8f8f8";
                }
              }}
              onMouseLeave={(e) => {
                e.target.style.backgroundColor = "#ffffff";
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24">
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
          </div>

          <RegAlert variant="error">{error}</RegAlert>
        </>
      ) : (
      <form className="reg-form" onSubmit={handleRegister} noValidate>
        <p className="reg-section-label">Account</p>

        {/* Google Sign-In Option */}
        <div
          className="reg-google-signin-section"
          style={{ marginBottom: "20px" }}
        >
          <label
            className="reg-terms-checkbox-row"
            htmlFor="register-terms-agree-google"
          >
            <input
              id="register-terms-agree-google"
              type="checkbox"
              checked={termsAccepted}
              onChange={(e) => setTermsAccepted(e.target.checked)}
              required
            />
            <span>I agree to the terms and conditions.</span>
          </label>

          <button
            type="button"
            className="reg-btn-google"
            onClick={handleGoogleSignIn}
            disabled={loading || !termsAccepted}
            style={{
              width: "100%",
              padding: "10px 16px",
              marginTop: "12px",
              backgroundColor: "#ffffff",
              border: "1px solid #dadce0",
              borderRadius: "4px",
              fontSize: "14px",
              fontWeight: "500",
              cursor: loading || !termsAccepted ? "not-allowed" : "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              opacity: loading || !termsAccepted ? 0.6 : 1,
              transition: "background-color 0.2s",
            }}
            onMouseEnter={(e) => {
              if (!loading && termsAccepted) {
                e.target.style.backgroundColor = "#f8f8f8";
              }
            }}
            onMouseLeave={(e) => {
              e.target.style.backgroundColor = "#ffffff";
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24">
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
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            margin: "20px 0",
          }}
        >
          <hr style={{ flex: 1 }} />
          <span style={{ color: "#666", fontSize: "14px" }}>
            or continue with email
          </span>
          <hr style={{ flex: 1 }} />
        </div>

        <RegField
          id="reg-email"
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          placeholder="you@example.com"
        />
        <RegField
          id="reg-name"
          label="Full name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          autoComplete="name"
          placeholder="Jane Doe"
        />
        <RegField
          id="reg-phone"
          label="Phone"
          type="tel"
          value={phoneNumber}
          onChange={(e) => setPhoneNumber(e.target.value)}
          required
          autoComplete="tel"
          placeholder="(555) 555-0100"
        />

        <hr className="reg-divider" />
        <p className="reg-section-label">Mailing address</p>
        <RegField
          id="reg-street"
          label="Street address"
          type="text"
          value={streetAddress}
          onChange={(e) => setStreetAddress(e.target.value)}
          required
          autoComplete="street-address"
          placeholder="123 Main St"
        />
        <RegField
          id="reg-city"
          label="City"
          type="text"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          required
          autoComplete="address-level2"
          placeholder="City"
        />
        <div className="reg-row-2">
          <RegField
            id="reg-state"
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
            id="reg-zip"
            label="ZIP code"
            type="text"
            value={zipCode}
            onChange={(e) => setZipCode(e.target.value.replace(/\D/g, ""))}
            required
            autoComplete="postal-code"
            placeholder="12345"
            maxLength={5}
          />
        </div>

        <hr className="reg-divider" />
        <p className="reg-section-label">Password</p>
        <RegField
          id="reg-password"
          label="Password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="new-password"
          placeholder="Create a password"
        />
        <RegField
          id="reg-confirm-password"
          label="Confirm password"
          type="password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
          autoComplete="new-password"
          placeholder="Re-enter password"
        />

        <p className="reg-hint">{passwordRequirementsText}</p>
        <p className="reg-hint">
          Review terms: <Link to="/terms/user">User Terms and Conditions</Link>
        </p>
        <label
          className="reg-terms-checkbox-row"
          htmlFor="register-terms-agree"
        >
          <input
            id="register-terms-agree"
            type="checkbox"
            checked={termsAccepted}
            onChange={(e) => setTermsAccepted(e.target.checked)}
            required
          />
          <span>I agree to the terms and conditions.</span>
        </label>

        <RegAlert variant="error">{error}</RegAlert>

        <div className="reg-actions">
          <button type="submit" className="reg-btn-primary" disabled={loading}>
            {loading ? "Creating account…" : "Create account"}
          </button>
        </div>

        <div style={{ marginTop: "20px", textAlign: "center" }}>
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading || !termsAccepted}
            title="Sign up with Google"
            style={{
              background: "none",
              border: "none",
              cursor: loading || !termsAccepted ? "not-allowed" : "pointer",
              padding: "8px",
              opacity: loading || !termsAccepted ? 0.6 : 1,
              transition: "opacity 0.2s",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
            }}
            onMouseEnter={(e) => {
              if (!loading && termsAccepted) {
                e.target.style.opacity = "0.8";
              }
            }}
            onMouseLeave={(e) => {
              e.target.style.opacity = loading || !termsAccepted ? "0.6" : "1";
            }}
          >
            <svg width="32" height="32" viewBox="0 0 24 24">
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
          </button>
        </div>
      </form>
      )}
    </RegPage>
    </>
  );
};

export default Register;
