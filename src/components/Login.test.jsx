import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { BrowserRouter as Router } from "react-router-dom";
import Login from "./Login";
import { onAuthStateChanged, signInWithEmailAndPassword } from "firebase/auth";
import { getDoc } from "firebase/firestore";

const originalFetch = global.fetch;

// Mock Firebase
jest.mock("../firebase", () => ({
  auth: {},
  db: {},
}));

jest.mock("firebase/auth", () => ({
  signInWithEmailAndPassword: jest.fn(),
  signInWithPopup: jest.fn(),
  signOut: jest.fn(),
  GoogleAuthProvider: jest.fn(),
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
      .mockResolvedValueOnce({ exists: () => true });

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

  it("redirects admin accounts to /admin from the admin login page", async () => {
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
        <Login title="Admin Login" redirectTo="/admin" />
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
      json: async () => ({ accountType: "partner" }),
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
        "This email belongs to a partner account. Please use Partner Login.",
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
      json: async () => ({ accountType: "customer" }),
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
        "This email belongs to a customer account. Please use Customer Login.",
      ),
    ).toBeInTheDocument();
  });

  it("redirects standard users to /profile after successful login", async () => {
    signInWithEmailAndPassword.mockResolvedValue({
      user: { uid: "user-123", email: "user@example.com" },
    });
    // Mock getDoc to return exists: false for the partners collection check
    getDoc.mockResolvedValue({
      exists: () => false,
    });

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
});
