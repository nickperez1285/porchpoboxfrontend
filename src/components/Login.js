import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";

import { auth, db } from "../firebase";
import {
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithCredential,
  signOut,
  deleteUser,
  linkWithCredential,
  GoogleAuthProvider,
  onAuthStateChanged,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { RegPage, RegField, RegAlert } from "./RegFormPrimitives";
import Seo from "./Seo";
import {
  lookupAccountDetails,
  lookupAccountType,
} from "../utils/accountType";

const ACCOUNT_CONFLICT_MESSAGE =
  "This email has conflicting account profiles. Please contact support.";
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
  const [googleLinkNotice, setGoogleLinkNotice] = useState("");
  const [googleAccountLink, setGoogleAccountLink] = useState(null);
  const [showPasswordReset, setShowPasswordReset] = useState(false);

  const startGoogleAccountLink = ({ credential, user, email }) => {
    if (!credential || !email) return false;
    setGoogleAccountLink({ credential, user, email });
    setEmail(email);
    setPassword("");
    setError("");
    setShowPasswordReset(false);
    setGoogleLinkNotice(
      "This email already has a Porch P.O. Box account. Enter its password to link Google sign-in to that account.",
    );
    return true;
  };

  const cancelGoogleAccountLink = async () => {
    try {
      if (googleAccountLink?.user) {
        await signOut(auth);
      }
      setGoogleAccountLink(null);
      setGoogleLinkNotice("");
      setPassword("");
      setShowPasswordReset(false);
    } catch (cancelError) {
      console.error("Unable to cancel Google account linking:", cancelError);
      setError("Unable to cancel Google linking. Please try again.");
    }
  };

  const completeGoogleAccountLink = async () => {
    if (!googleAccountLink) return;
    if (
      email.trim().toLowerCase() !== googleAccountLink.email.toLowerCase()
    ) {
      setError("Use the same email address as your Google account.");
      return;
    }
    if (!password) {
      setError("Enter the password for this existing account to continue.");
      return;
    }

    setLoading(true);
    setError("");
    setShowPasswordReset(false);
    try {
      const { user: existingUser } = await signInWithEmailAndPassword(
        auth,
        googleAccountLink.email,
        password,
      );
      const [partnerDoc, customerDoc] = await Promise.all([
        getDoc(doc(db, "partners", existingUser.uid)),
        getDoc(doc(db, "users", existingUser.uid)),
      ]);

      if (partnerDoc.exists() && customerDoc.exists()) {
        await signOut(auth);
        setError(ACCOUNT_CONFLICT_MESSAGE);
        return;
      }
      if (!partnerDoc.exists() && !customerDoc.exists()) {
        await signOut(auth);
        setError(
          "The password verified, but this sign-in does not own the account profile. Sign in with the original account provider or contact support. No profile was changed.",
        );
        return;
      }

      const accountProfile = partnerDoc.exists()
        ? partnerDoc.data()
        : customerDoc.data();
      if (
        accountProfile.email &&
        accountProfile.email.trim().toLowerCase() !==
          googleAccountLink.email.toLowerCase()
      ) {
        await signOut(auth);
        setError("The password belongs to a different account.");
        return;
      }

      try {
        await linkWithCredential(existingUser, googleAccountLink.credential);
      } catch (linkError) {
        if (
          ![
            "auth/credential-already-in-use",
            "auth/email-already-in-use",
          ].includes(linkError.code) ||
          !googleAccountLink.user
        ) {
          throw linkError;
        }

        if (googleAccountLink.user.uid === existingUser.uid) {
          throw linkError;
        }

        await signOut(auth);
        const { user: temporaryUser } = await signInWithCredential(
          auth,
          googleAccountLink.credential,
        );
        if (temporaryUser.uid !== googleAccountLink.user.uid) {
          throw new Error("Google sign-in resolved to a different account.");
        }
        await deleteUser(temporaryUser);

        const { user: verifiedUser } = await signInWithEmailAndPassword(
          auth,
          googleAccountLink.email,
          password,
        );
        if (verifiedUser.uid !== existingUser.uid) {
          await signOut(auth);
          throw new Error("Unable to verify the existing account.");
        }
        await linkWithCredential(verifiedUser, googleAccountLink.credential);
      }

      setGoogleAccountLink(null);
      setGoogleLinkNotice("");
      if (partnerDoc.exists()) {
        navigate("/partner");
      } else if (accountProfile.isAdmin === true) {
        navigate("/admin");
      } else if (accountProfile.termsAccepted) {
        navigate("/profile");
      } else {
        navigate("/account?mode=signup&role=customer&google=1");
      }
    } catch (linkError) {
      console.error("Google account linking failed:", linkError);
      setError(
        CREDENTIAL_ERROR_CODES.includes(linkError.code)
          ? "We couldn't verify that password. Check that it's the password for this Porch P.O. Box account, or reset it if needed."
          : linkError.message ||
              "Unable to link Google sign-in to this account. Please try again.",
      );
      setShowPasswordReset(CREDENTIAL_ERROR_CODES.includes(linkError.code));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, () => {});
    return () => unsubscribe();
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (googleAccountLink) {
      await completeGoogleAccountLink();
      return;
    }
    setError("");
    setGoogleLinkNotice("");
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
          customerData.isAdmin === true ? "/admin" : "/profile",
        );
        return;
      }

      await signOut(auth);
      setError("We couldn't find a Porch P.O. Box account for this email. Create an account below to get started.");
    } catch (err) {
      if (CREDENTIAL_ERROR_CODES.includes(err.code)) {
        try {
          const accountType = await lookupAccountType(email);
          if (accountType === "partner" || accountType === "admin") {
            const accountLabel =
              accountType === "admin" ? "an admin" : "a partner";
            setError(
              `This email belongs to ${accountLabel} account. Sign in with the method used to create it.`,
            );
            return;
          }
          if (accountType === "customer" && redirectTo === "/partner") {
            setError(
              "This email belongs to a customer account. Sign in with the method used to create it.",
            );
            return;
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
    setShowPasswordReset(false);
    setLoading(true);

    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters?.({ prompt: "select_account" });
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

      if (userDoc.exists()) {
        const userData = userDoc.data();
        if (userData.isAdmin === true) {
          navigate("/admin");
          return;
        }
        if (userData.termsAccepted) {
          navigate("/profile");
          return;
        }
        navigate("/profile");
        return;
      }

      let accountDetails;
      try {
        accountDetails = await lookupAccountDetails(
          result.user.email || email,
        );
      } catch (lookupError) {
        await signOut(auth);
        throw lookupError;
      }
      const { accountType, hasPasswordProvider } = accountDetails;
      if (accountType === "conflict") {
        await signOut(auth);
        setError(ACCOUNT_CONFLICT_MESSAGE);
        return;
      }
      if (
        accountType === "partner" ||
        accountType === "customer" ||
        accountType === "admin"
      ) {
        if (hasPasswordProvider !== true) {
          await signOut(auth);
          setError(
            hasPasswordProvider === false
              ? "This existing account uses Google and has no password to verify. Sign in with Google again and choose the Google account originally used for this Porch P.O. Box account."
              : "We couldn't confirm that this account supports password sign-in. Sign in with the original account provider or contact support.",
          );
          return;
        }
        const credential = GoogleAuthProvider.credentialFromResult(result);
        if (
          startGoogleAccountLink({
            credential,
            user: result.user,
            email: result.user.email || email,
          })
        ) {
          return;
        }
        await signOut(auth);
        setError(
          "This email already has an account. Sign in with the method used to create it.",
        );
        return;
      }

      await signOut(auth);
      setError(
        redirectTo === "/admin"
          ? "No admin account was found for this Google email. Use the Google account registered as an admin or contact support."
          : "No account was found for this Google email. Choose a customer or partner sign-up option if you are new.",
      );
    } catch (err) {
      console.error("Google sign-in error:", err);

      if (err.code === "auth/popup-closed-by-user") {
        setError("Sign-in was cancelled. Please try again.");
      } else if (err.code === "auth/account-exists-with-different-credential") {
        const credential = GoogleAuthProvider.credentialFromError(err);
        const accountEmail = err.customData?.email || email;
        if (!startGoogleAccountLink({ credential, email: accountEmail })) {
          setError(
            "This email already has an account. Sign in with the method used to create it.",
          );
        }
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
        disabled={loading || !!googleAccountLink}
        style={{
          width: "100%",
          padding: "14px 16px",
          marginBottom: "12px",
          backgroundColor: "#ffffff",
          border: "1px solid #ddd",
          borderRadius: "12px",
          fontSize: "15px",
          fontWeight: "500",
          cursor: loading || googleAccountLink ? "not-allowed" : "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "8px",
          opacity: loading || googleAccountLink ? 0.6 : 1,
          transition: "background-color 0.2s",
        }}
        onMouseEnter={(e) => {
          if (!loading && !googleAccountLink) {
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
        {googleAccountLink && showPasswordReset && (
          <p className="reg-hint" role="status">
            <Link
              to={`/forgot-password?email=${encodeURIComponent(
                googleAccountLink.email,
              )}`}
            >
              Reset this account's password
            </Link>
          </p>
        )}
        {googleLinkNotice && (
          <p className="reg-hint" role="status">
            {googleLinkNotice}
          </p>
        )}

        <button
          type="submit"
          className="reg-btn-primary"
          disabled={loading}
          style={{ width: "100%", marginTop: 10 }}
        >
          {loading
            ? "Signing in…"
            : googleAccountLink
              ? "Verify password & link Google"
              : "Sign in"}
        </button>
        {googleAccountLink && (
          <button
            type="button"
            className="reg-btn-secondary"
            onClick={cancelGoogleAccountLink}
            disabled={loading}
          >
            Cancel Google linking
          </button>
        )}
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
