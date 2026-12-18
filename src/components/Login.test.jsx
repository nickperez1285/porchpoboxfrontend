import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { BrowserRouter as Router } from "react-router-dom";
import Login from "./Login";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithCredential,
  signInWithPopup,
  signOut,
  deleteUser,
  linkWithCredential,
  GoogleAuthProvider,
} from "firebase/auth";
import { getDoc } from "firebase/firestore";

const originalFetch = global.fetch;

// Mock Firebase
jest.mock("../firebase", () => ({
  auth: {},
  db: {},
}));

jest.mock("firebase/auth", () => ({
  signInWithEmailAndPassword: jest.fn(),
  signInWithCredential: jest.fn(),
  signInWithPopup: jest.fn(),
  signOut: jest.fn(),
  deleteUser: jest.fn(),
  linkWithCredential: jest.fn(),
  GoogleAuthProvider: Object.assign(jest.fn(), {
    credentialFromResult: jest.fn(),
    credentialFromError: jest.fn(),
  }),
  onAuthStateChanged: jest.fn(() => jest.fn()),
}));

jest.mock("firebase/firestore", () => ({
  doc: jest.fn(),
  getDoc: jest.fn(),
}));

// Mock useNavigate
const mockNavigate = jest.fn();
jest.mock("react-router-dom", () => ({
  ...jest.requireActual("react-router-dom"),
  useNavigate: () => mockNavigate,
}));

describe("Login Component", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    onAuthStateChanged.mockReturnValue(jest.fn());
  });

  afterEach(() => {
    if (originalFetch) {
      global.fetch = originalFetch;
    } else {
      delete global.fetch;
    }
  });

  it("redirects partners to /partner after successful login", async () => {
    signInWithEmailAndPassword.mockResolvedValue({
      user: { uid: "partner-123", email: "partner@example.com" },
    });
    getDoc
      .mockResolvedValueOnce({ exists: () => true })
      .mockResolvedValueOnce({ exists: () => false });

    render(
      <Router>
        <Login title="Partner Login" redirectTo="/partner" />
      </Router>,
    );

    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: "partner@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign in$/i }));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/partner");
    });
  });

  it("redirects admin accounts to /admin from the shared login", async () => {
    signInWithEmailAndPassword.mockResolvedValue({
      user: { uid: "admin-123", email: "admin@example.com" },
    });
    getDoc
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ isAdmin: true }),
      });

    render(
      <Router>
        <Login />
      </Router>,
    );

    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: "admin@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign in$/i }));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/admin");
    });
  });

  it("shows a partner login hint when a partner uses customer login", async () => {
    signInWithEmailAndPassword.mockRejectedValue({
      code: "auth/invalid-credential",
      message: "Invalid credential",
    });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        accountType: "partner",
        hasPasswordProvider: true,
      }),
    });

    render(
      <Router>
        <Login />
      </Router>,
    );

    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: "partner@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign in$/i }));

    expect(
      await screen.findByText(
        "This email belongs to a partner account. Sign in with the method used to create it.",
      ),
    ).toBeInTheDocument();
  });

  it("shows a customer login hint when a customer uses partner login", async () => {
    signInWithEmailAndPassword.mockRejectedValue({
      code: "auth/invalid-credential",
      message: "Invalid credential",
    });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        accountType: "customer",
        hasPasswordProvider: true,
      }),
    });

    render(
      <Router>
        <Login title="Partner Login" redirectTo="/partner" />
      </Router>,
    );

    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: "customer@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign in$/i }));

    expect(
      await screen.findByText(
        "This email belongs to a customer account. Sign in with the method used to create it.",
      ),
    ).toBeInTheDocument();
  });

  it("redirects standard users to /profile after successful login", async () => {
    signInWithEmailAndPassword.mockResolvedValue({
      user: { uid: "user-123", email: "user@example.com" },
    });
    getDoc
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({ exists: () => true, data: () => ({}) });

    render(
      <Router>
        <Login />
      </Router>,
    );

    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign in$/i }));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/profile");
    });
  });

  it("redirects Google partner accounts to /partner", async () => {
    signInWithPopup.mockResolvedValue({
      user: { uid: "partner-google", email: "partner@example.com" },
    });
    getDoc
      .mockResolvedValueOnce({ exists: () => true })
      .mockResolvedValueOnce({ exists: () => false });

    render(
      <Router>
        <Login />
      </Router>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Sign in with Google/i }));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/partner");
    });
  });

  it("redirects Google customer accounts to /profile", async () => {
    signInWithPopup.mockResolvedValue({
      user: { uid: "customer-google", email: "customer@example.com" },
    });
    getDoc
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ termsAccepted: true }),
      });

    render(
      <Router>
        <Login />
      </Router>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Sign in with Google/i }));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/profile");
    });
  });

  it("redirects Google admins to /admin from the shared login even without customer terms", async () => {
    signInWithPopup.mockResolvedValue({
      user: { uid: "admin-google", email: "admin@example.com" },
    });
    getDoc
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ isAdmin: true }),
      });

    render(
      <Router>
        <Login />
      </Router>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Sign in with Google/i }));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/admin");
    });
    expect(signOut).not.toHaveBeenCalled();
  });

  it("does not ask for a password when the existing account is Google-only", async () => {
    signInWithPopup.mockResolvedValue({
      user: { uid: "google-temp", email: "partner@example.com" },
    });
    getDoc
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({ exists: () => false });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        accountType: "partner",
        hasPasswordProvider: false,
      }),
    });

    render(
      <Router>
        <Login />
      </Router>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Sign in with Google/i }));

    expect(
      await screen.findByText(/uses Google and has no password to verify/i),
    ).toBeInTheDocument();
    expect(signInWithEmailAndPassword).not.toHaveBeenCalled();
    expect(signOut).toHaveBeenCalled();
  });

  it("does not ask for a password when account provider details are unavailable", async () => {
    signInWithPopup.mockResolvedValue({
      user: { uid: "google-temp", email: "partner@example.com" },
    });
    getDoc
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({ exists: () => false });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ accountType: "partner" }),
    });

    render(
      <Router>
        <Login />
      </Router>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Sign in with Google/i }));

    expect(
      await screen.findByText(/couldn't confirm that this account supports password sign-in/i),
    ).toBeInTheDocument();
    expect(signInWithEmailAndPassword).not.toHaveBeenCalled();
    expect(signOut).toHaveBeenCalled();
  });

  it("recognizes an admin profile found by Auth email instead of sending it to customer signup", async () => {
    signInWithPopup.mockResolvedValue({
      user: { uid: "google-admin-temp", email: "admin@example.com" },
    });
    getDoc
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({ exists: () => false });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        accountType: "admin",
        hasPasswordProvider: false,
      }),
    });

    render(
      <Router>
        <Login />
      </Router>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Sign in with Google/i }));

    expect(
      await screen.findByText(/existing account uses Google/i),
    ).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(signOut).toHaveBeenCalled();
  });

  it("does not turn an unknown Google login into a customer signup automatically", async () => {
    signInWithPopup.mockResolvedValue({
      user: { uid: "new-google-user", email: "new@example.com" },
    });
    getDoc
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({ exists: () => false });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ accountType: "unknown" }),
    });

    render(
      <Router>
        <Login />
      </Router>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Sign in with Google/i }));

    expect(await screen.findByText(/choose a customer or partner sign-up option/i))
      .toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(signOut).toHaveBeenCalled();
  });

  it("shows an admin-specific message for unknown Google sign-in at the admin login route", async () => {
    signInWithPopup.mockResolvedValue({
      user: { uid: "unknown-google", email: "unknown@example.com" },
    });
    getDoc
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({ exists: () => false });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ accountType: "unknown" }),
    });

    render(
      <Router>
        <Login redirectTo="/admin" />
      </Router>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Sign in with Google/i }));

    expect(await screen.findByText(/no admin account was found/i))
      .toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(signOut).toHaveBeenCalled();
  });

  it("links a Google sign-in to an existing partner account after password verification", async () => {
    const temporaryGoogleUser = {
      uid: "google-temp",
      email: "partner@example.com",
    };
    const existingPartnerUser = {
      uid: "partner-password",
      email: "partner@example.com",
    };
    const googleCredential = { providerId: "google.com" };
    signInWithPopup.mockResolvedValue({ user: temporaryGoogleUser });
    signInWithEmailAndPassword.mockResolvedValue({
      user: existingPartnerUser,
    });
    GoogleAuthProvider.credentialFromResult.mockReturnValue(googleCredential);
    getDoc
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ email: "partner@example.com" }),
      })
      .mockResolvedValueOnce({ exists: () => false });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        accountType: "partner",
        hasPasswordProvider: true,
      }),
    });

    render(
      <Router>
        <Login />
      </Router>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Sign in with Google/i }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      /enter its password to link Google sign-in/i,
    );
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: "password123" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Verify password & link Google/i }),
    );

    await waitFor(() => {
      expect(linkWithCredential).toHaveBeenCalledWith(
        existingPartnerUser,
        googleCredential,
      );
      expect(mockNavigate).toHaveBeenCalledWith("/partner");
    });
  });

  it("routes an admin to the admin portal after linking Google from the shared login", async () => {
    const temporaryGoogleUser = {
      uid: "google-temp",
      email: "admin@example.com",
    };
    const existingAdminUser = {
      uid: "admin-password",
      email: "admin@example.com",
    };
    signInWithPopup.mockResolvedValue({ user: temporaryGoogleUser });
    signInWithEmailAndPassword.mockResolvedValue({ user: existingAdminUser });
    GoogleAuthProvider.credentialFromResult.mockReturnValue({
      providerId: "google.com",
    });
    getDoc
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ email: "admin@example.com", isAdmin: true }),
      });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        accountType: "admin",
        hasPasswordProvider: true,
      }),
    });

    render(
      <Router>
        <Login />
      </Router>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Sign in with Google/i }));
    await screen.findByRole("status");
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: "password123" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Verify password & link Google/i }),
    );

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/admin");
    });
  });

  it("does not offer password reset when verified credentials have no matching profile", async () => {
    const temporaryGoogleUser = {
      uid: "google-temp",
      email: "partner@example.com",
    };
    signInWithPopup.mockResolvedValue({ user: temporaryGoogleUser });
    signInWithEmailAndPassword.mockResolvedValue({
      user: { uid: "orphan-password-user", email: "partner@example.com" },
    });
    GoogleAuthProvider.credentialFromResult.mockReturnValue({
      providerId: "google.com",
    });
    getDoc
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({ exists: () => false });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        accountType: "partner",
        hasPasswordProvider: true,
      }),
    });

    render(
      <Router>
        <Login />
      </Router>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Sign in with Google/i }));
    await screen.findByRole("status");
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: "password123" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Verify password & link Google/i }),
    );

    expect(
      await screen.findByText(/password verified, but this sign-in does not own/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Reset this account's password/i }),
    ).not.toBeInTheDocument();
    expect(signOut).toHaveBeenCalled();
    expect(linkWithCredential).not.toHaveBeenCalled();
  });

  it("removes a temporary Google account only after password verification, then links the provider", async () => {
    const temporaryGoogleUser = {
      uid: "google-temp",
      email: "partner@example.com",
    };
    const existingPartnerUser = {
      uid: "partner-password",
      email: "partner@example.com",
    };
    const googleCredential = { providerId: "google.com" };
    signInWithPopup.mockResolvedValue({ user: temporaryGoogleUser });
    signInWithEmailAndPassword
      .mockResolvedValueOnce({ user: existingPartnerUser })
      .mockResolvedValueOnce({ user: existingPartnerUser });
    signInWithCredential.mockResolvedValue({ user: temporaryGoogleUser });
    GoogleAuthProvider.credentialFromResult.mockReturnValue(googleCredential);
    linkWithCredential
      .mockRejectedValueOnce({ code: "auth/credential-already-in-use" })
      .mockResolvedValueOnce({ user: existingPartnerUser });
    getDoc
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ email: "partner@example.com" }),
      })
      .mockResolvedValueOnce({ exists: () => false });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        accountType: "partner",
        hasPasswordProvider: true,
      }),
    });

    render(
      <Router>
        <Login />
      </Router>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Sign in with Google/i }));
    await screen.findByRole("status");
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: "password123" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Verify password & link Google/i }),
    );

    await waitFor(() => {
      expect(deleteUser).toHaveBeenCalledWith(temporaryGoogleUser);
      expect(linkWithCredential).toHaveBeenCalledTimes(2);
      expect(mockNavigate).toHaveBeenCalledWith("/partner");
    });
  });

  it("signs out accounts that have both customer and partner profiles", async () => {
    signInWithEmailAndPassword.mockResolvedValue({
      user: { uid: "conflicted-user", email: "both@example.com" },
    });
    getDoc
      .mockResolvedValueOnce({ exists: () => true })
      .mockResolvedValueOnce({ exists: () => true });

    render(
      <Router>
        <Login />
      </Router>,
    );

    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: "both@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: /^Sign in$/i }));

    expect(await screen.findByText(/conflicting account profiles/i)).toBeInTheDocument();
    expect(signOut).toHaveBeenCalled();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
