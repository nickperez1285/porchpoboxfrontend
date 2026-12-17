import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";

import { auth, db } from "../firebase";
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  GoogleAuthProvider,
  onAuthStateChanged,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { RegPage, RegField, RegAlert } from "./RegFormPrimitives";
import Seo from "./Seo";
import { resolvePartnerLogin } from "../utils/partnerLogin";
import { getApiUrl } from "../config/api";

const ACCOUNT_CONFLICT_MESSAGE =
  "This email has conflicting customer and partner profiles. Please contact support.";
const CREDENTIAL_ERROR_CODES = [
  "auth/invalid-credential",
  "auth/user-not-found",
  "auth/wrong-password",
];

const Login = ({ title = "Login", redirectTo = "/profile" }) => {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, () => {});
    return () => unsubscribe();
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const credential = await signInWithEmailAndPassword(
        auth,
        email,
        password,
      );

      const [partnerDoc, customerDoc] = await Promise.all([
        getDoc(doc(db, "partners", credential.user.uid)),
        getDoc(doc(db, "users", credential.user.uid)),
      ]);
      if (partnerDoc.exists() && customerDoc.exists()) {
        await signOut(auth);
        setError(ACCOUNT_CONFLICT_MESSAGE);
        return;
      }

      if (partnerDoc.exists()) {
        navigate("/partner");
        return;
      }

      if (customerDoc.exists()) {
        const customerData = customerDoc.data();
        navigate(
          redirectTo === "/admin" && customerData.isAdmin === true
            ? "/admin"
            : "/profile",
        );
        return;
      }

      const partnerResult = await resolvePartnerLogin(credential.user);
      if (partnerResult.action === "error") {
        await signOut(auth);
        setError(partnerResult.message);
        return;
      }

      if (partnerResult.path === "/partner") {
        navigate("/partner");
        return;
      }

      await signOut(auth);
      setError("We couldn't find a Porch P.O. Box account for this email. Create an account below to get started.");
    } catch (err) {
      if (CREDENTIAL_ERROR_CODES.includes(err.code)) {
        try {
          const response = await fetch(
            getApiUrl("/api/notifications/login-account-type"),
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ email }),
            },
          );
          if (response.ok) {
            const { accountType } = await response.json();
            if (accountType === "partner") {
              setError(
                "This email belongs to a partner account. Please use Partner Login.",
              );
              return;
            }
            if (accountType === "customer" && redirectTo === "/partner") {
              setError(
                "This email belongs to a customer account. Please use Customer Login.",
              );
              return;
            }
          }
        } catch (lookupError) {
          console.warn("Login account type lookup failed:", lookupError);
        }

        setError(
          "The email or password is incorrect. If you haven't created an account yet, use the sign-up links above.",
        );
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError("");
    setLoading(true);

    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);

      const [partnerDoc, userDoc] = await Promise.all([
        getDoc(doc(db, "partners", result.user.uid)),
        getDoc(doc(db, "users", result.user.uid)),
      ]);
      if (partnerDoc.exists() && userDoc.exists()) {
        await signOut(auth);
        setError(ACCOUNT_CONFLICT_MESSAGE);
        return;
      }

      if (partnerDoc.exists()) {
        navigate("/partner");
        return;
      }

      if (userDoc.exists() && userDoc.data().termsAccepted) {
        const userData = userDoc.data();
        navigate(
          redirectTo === "/admin" && userData.isAdmin === true
            ? "/admin"
            : "/profile",
        );
        return;
      }

      const partnerResult = await resolvePartnerLogin(result.user);
      if (partnerResult.action === "error") {
        await signOut(auth);
        setError(partnerResult.message);
        return;
      }
      if (partnerResult.path === "/partner") {
        navigate("/partner");
        return;
      }

      await signOut(auth);
      navigate("/account?mode=signup&role=customer&google=1");
    } catch (err) {
      console.error("Google sign-in error:", err);

      if (err.code === "auth/popup-closed-by-user") {
        setError("Sign-in was cancelled. Please try again.");
      } else {
        setError(
          err.message || "Failed to sign in with Google. Please try again.",
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Seo
        title={title}
        description="Sign in to Porch P.O. Box to manage your secure package delivery, pickup location, and subscription."
        keywords="package receiving login, secure package delivery, package pickup account, Porch P.O. Box"
        path="/account"
      />
      <RegPage
        title="Sign in"
        subtitle="Welcome back to Porch P.O. Box. Sign in to manage your deliveries."
      >
      {/* Google Sign-In Button */}
      <button
        type="button"
        onClick={handleGoogleSignIn}
        disabled={loading}
        style={{
          width: "100%",
          padding: "14px 16px",
          marginBottom: "12px",
          backgroundColor: "#ffffff",
          border: "1px solid #ddd",
          borderRadius: "12px",
          fontSize: "15px",
          fontWeight: "500",
          cursor: loading ? "not-allowed" : "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "8px",
          opacity: loading ? 0.6 : 1,
          transition: "background-color 0.2s",
        }}
        onMouseEnter={(e) => {
          if (!loading) {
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
        Sign in with Google
      </button>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "12px",
          margin: "20px 0",
        }}
      >
        <hr style={{ flex: 1 }} />
        <span style={{ color: "#666", fontSize: "14px" }}>or</span>
        <hr style={{ flex: 1 }} />
      </div>

      <form
        onSubmit={handleLogin}
        style={{ display: "flex", flexDirection: "column", gap: 10 }}
      >
        <RegField
          id="login-email"
          label="Email Address"
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={loading}
        />
        <RegField
          id="login-password"
          label="Password"
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={loading}
        />

        <RegAlert variant="error">{error}</RegAlert>

        <button
          type="submit"
          className="reg-btn-primary"
          disabled={loading}
          style={{ width: "100%", marginTop: 10 }}
        >
          {loading ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <div
        style={{
          marginTop: 24,
          textAlign: "center",
          display: "flex",
          justifyContent: "center",
          gap: 20,
          fontSize: 14,
        }}
      >
        <Link
          to="/forgot-password"
          style={{ color: "#666", textDecoration: "none" }}
        >
          Forgot Password?
        </Link>
        <Link
          to="/account?mode=signup&role=customer"
          style={{ color: "#1557d6", fontWeight: 700, textDecoration: "none" }}
        >
          Create an account
        </Link>
      </div>
    </RegPage>
    </>
  );
};

export default Login;
