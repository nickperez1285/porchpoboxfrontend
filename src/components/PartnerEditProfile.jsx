import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updateEmail,
  updatePassword,
} from "firebase/auth";
import { doc, updateDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import StoreHoursScrollPicker, {
  DEFAULT_STORE_HOURS
} from "./StoreHoursScrollPicker";
import { RegPage, RegField, RegAlert } from "./RegFormPrimitives";

const PartnerEditProfile = ({ user, partnerProfile, onProfileUpdated }) => {
  const navigate = useNavigate();
  const [businessName, setBusinessName] = useState(
    partnerProfile.businessName || "",
  );
  const [firstName, setFirstName] = useState(partnerProfile.firstName || "");
  const [lastName, setLastName] = useState(partnerProfile.lastName || "");
  const [phoneNumber, setPhoneNumber] = useState(
    partnerProfile.phoneNumber || "",
  );
  const [email, setEmail] = useState(user.email || partnerProfile.email || "");
  const [streetAddress, setStreetAddress] = useState(
    partnerProfile.streetAddress || ""
  );
  const [city, setCity] = useState(partnerProfile.city || "");
  const [state, setState] = useState(partnerProfile.state || "");
  const [zipCode, setZipCode] = useState(partnerProfile.zipCode || "");
  const [storeHours, setStoreHours] = useState(
    partnerProfile.storeHours || DEFAULT_STORE_HOURS
  );
  const [prefPaymentMethod, setPrefPaymentMethod] = useState(partnerProfile.prefPaymentMethod || "");
  const [prefPaymentHandle, setPrefPaymentHandle] = useState(partnerProfile.prefPaymentHandle || "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const hasPasswordProvider = (
    user.providerData ||
    auth.currentUser?.providerData ||
    []
  ).some((provider) => provider.providerId === "password");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      if (email !== user.email) {
        await updateEmail(auth.currentUser, email);
      }

      const profileUpdates = {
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
        prefPaymentMethod,
        prefPaymentHandle:
          prefPaymentMethod === "cashapp" || prefPaymentMethod === "paypal"
            ? prefPaymentHandle
            : "",
      };
      await updateDoc(doc(db, "partners", user.uid), profileUpdates);
      onProfileUpdated?.(profileUpdates);

      setSuccess("Partner profile updated.");
      navigate("/partner/profile");
    } catch (err) {
      console.error("Error updating partner profile:", err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPasswordError("");
    setPasswordSuccess("");

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError("Enter your current password and choose a new password.");
      return;
    }

    if (newPassword.length < 6) {
      setPasswordError("Your new password must be at least 6 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("The new passwords do not match.");
      return;
    }

    const currentUser = auth.currentUser;
    const accountEmail = currentUser?.email || user.email;
    if (!currentUser || !accountEmail) {
      setPasswordError("Unable to verify your account. Please sign in again.");
      return;
    }

    setPasswordLoading(true);
    try {
      const credential = EmailAuthProvider.credential(
        accountEmail,
        currentPassword,
      );
      await reauthenticateWithCredential(currentUser, credential);
      await updatePassword(currentUser, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSuccess("Your password has been updated.");
    } catch (passwordUpdateError) {
      console.error("Error updating partner password:", passwordUpdateError);
      if (
        ["auth/invalid-credential", "auth/wrong-password"].includes(
          passwordUpdateError.code,
        )
      ) {
        setPasswordError("Your current password is incorrect.");
      } else if (passwordUpdateError.code === "auth/requires-recent-login") {
        setPasswordError("Please sign in again before changing your password.");
      } else {
        setPasswordError(
          passwordUpdateError.message || "Unable to update your password.",
        );
      }
    } finally {
      setPasswordLoading(false);
    }
  };

  return (
    <RegPage
      title="Edit partner profile"
      subtitle="Update your business, location, and account details."
    >
      <form className="reg-form" onSubmit={handleSubmit} noValidate>
        <p className="reg-section-label">Business Information</p>
        <RegField
          id="edit-partner-business-name"
          label="Business name"
          value={businessName}
          onChange={(e) => setBusinessName(e.target.value)}
          required
          autoComplete="organization"
        />
        <RegField
          id="edit-partner-phone"
          label="Phone number"
          type="tel"
          value={phoneNumber}
          onChange={(e) => setPhoneNumber(e.target.value)}
          required
          autoComplete="tel"
        />

        <hr className="reg-divider" />
        <p className="reg-section-label">Contact</p>
        <div className="reg-row-2">
          <RegField
            id="edit-partner-first-name"
            label="First name"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            autoComplete="given-name"
          />
          <RegField
            id="edit-partner-last-name"
            label="Last name"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            autoComplete="family-name"
          />
        </div>
        <RegField
          id="edit-vendor-email"
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
        />

        <hr className="reg-divider" />
        <p className="reg-section-label">Location</p>
        <RegField
          id="edit-vendor-street"
          label="Street address"
          type="text"
          value={streetAddress}
          onChange={(e) => setStreetAddress(e.target.value)}
          required
          autoComplete="street-address"
        />
        <RegField
          id="edit-vendor-city"
          label="City"
          type="text"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          required
          autoComplete="address-level2"
        />
        <div className="reg-row-2">
          <RegField
            id="edit-vendor-state"
            label="State"
            type="text"
            value={state}
            onChange={(e) => setState(e.target.value.toUpperCase())}
            required
            autoComplete="address-level1"
            maxLength={2}
          />
          <RegField
            id="edit-vendor-zip"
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

        <hr className="reg-divider" />
        <p className="reg-section-label">Preferred Payment</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
          {[
            { value: "cashapp", label: "Cash App" },
            { value: "paypal", label: "PayPal" },
            { value: "check", label: "Check" },
          ].map((opt) => (
            <label key={opt.value} style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
              <input
                type="radio"
                name="prefPaymentMethod"
                value={opt.value}
                checked={prefPaymentMethod === opt.value}
                onChange={() => setPrefPaymentMethod(opt.value)}
              />
              {opt.label}
            </label>
          ))}
        </div>
        {(prefPaymentMethod === "cashapp" || prefPaymentMethod === "paypal") && (
          <RegField
            id="edit-vendor-payment-handle"
            label={prefPaymentMethod === "cashapp" ? "Cash App Handle (e.g. $YourName)" : "PayPal Email or Handle"}
            type="text"
            value={prefPaymentHandle}
            onChange={(e) => setPrefPaymentHandle(e.target.value)}
            autoComplete="off"
          />
        )}

        <RegAlert variant="error">{error}</RegAlert>
        <RegAlert variant="success">{success}</RegAlert>

        <div className="reg-actions">
          <button type="submit" className="reg-btn-primary" disabled={loading}>
            {loading ? "Saving…" : "Save changes"}
          </button>
          <Link to="/partner/profile" className="reg-btn-secondary">
            Cancel
          </Link>
        </div>
      </form>

      <hr className="reg-divider" />
      <section className="partner-password-section">
        <p className="reg-section-label">Change Password</p>
        {hasPasswordProvider ? (
          <form
            className="reg-form"
            onSubmit={handlePasswordChange}
            noValidate
          >
            <p className="partner-password-help">
              Verify your current password, then enter and confirm your new
              password.
            </p>
            <RegField
              id="partner-current-password"
              label="Current password"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
            <RegField
              id="partner-new-password"
              label="New password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              autoComplete="new-password"
            />
            <RegField
              id="partner-confirm-password"
              label="Confirm new password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              autoComplete="new-password"
            />
            <RegAlert variant="error">{passwordError}</RegAlert>
            <RegAlert variant="success">{passwordSuccess}</RegAlert>
            <Link
              className="partner-password-reset-link"
              to={`/forgot-password?email=${encodeURIComponent(user.email || "")}`}
            >
              Forgot your current password?
            </Link>
            <div className="reg-actions">
              <button
                type="submit"
                className="reg-btn-primary"
                disabled={passwordLoading}
              >
                {passwordLoading ? "Updating…" : "Update password"}
              </button>
            </div>
          </form>
        ) : (
          <p className="partner-password-help">
            This account uses Google sign-in, so its password is managed by
            Google.{" "}
            <a
              href="https://myaccount.google.com/security"
              target="_blank"
              rel="noreferrer"
            >
              Open Google Account security
            </a>
            .
          </p>
        )}
      </section>
    </RegPage>
  );
};

export default PartnerEditProfile;
