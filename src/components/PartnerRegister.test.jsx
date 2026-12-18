import React from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  updateProfile,
} from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import PartnerRegister from "./PartnerRegister";

jest.mock("../firebase", () => ({ auth: {}, db: {} }));
jest.mock("../config/api", () => ({ getApiUrl: (path) => path }));
jest.mock("firebase/auth", () => ({
  createUserWithEmailAndPassword: jest.fn(),
  GoogleAuthProvider: jest.fn(),
  onAuthStateChanged: jest.fn(),
  signInWithPopup: jest.fn(),
  signOut: jest.fn(),
  updateProfile: jest.fn(),
}));
jest.mock("firebase/firestore", () => ({
  doc: jest.fn(),
  getDoc: jest.fn(),
  serverTimestamp: jest.fn(),
  setDoc: jest.fn(),
}));
jest.mock("./StoreHoursScrollPicker", () => {
  const React = require("react");
  return {
    __esModule: true,
    DEFAULT_STORE_HOURS: "Mon-Fri | 9:00 AM – 5:00 PM",
    default: ({ value }) => React.createElement("div", null, value),
  };
});

const registeredUser = {
  uid: "partner-user",
  email: "alex@example.com",
  getIdToken: jest.fn(),
};

describe("PartnerRegister", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    doc.mockReturnValue("partner-doc");
    getDoc.mockResolvedValue({ exists: () => false });
    serverTimestamp.mockReturnValue("server-time");
    setDoc.mockResolvedValue(undefined);
    updateProfile.mockResolvedValue(undefined);
    registeredUser.getIdToken.mockResolvedValue("test-token");
    onAuthStateChanged.mockImplementation((_auth, callback) => {
      void callback(registeredUser);
      return jest.fn();
    });
    global.fetch = jest.fn((url) =>
      Promise.resolve({
        ok: true,
        json: async () =>
          url.includes("login-account-type")
            ? { accountType: "unknown" }
            : {},
      }),
    );
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("collects and saves the partner contact's first and last name", async () => {
    render(
      <MemoryRouter>
        <PartnerRegister />
      </MemoryRouter>,
    );

    await screen.findByLabelText("First name");
    fireEvent.change(screen.getByLabelText(/Name of Business/), {
      target: { value: "Main Street Shop" },
    });
    fireEvent.change(screen.getByLabelText("First name"), {
      target: { value: "Alex" },
    });
    fireEvent.change(screen.getByLabelText("Last name"), {
      target: { value: "Rivera" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /Business phone/ }), {
      target: { value: "555-555-0100" },
    });
    fireEvent.change(screen.getByLabelText("Street address"), {
      target: { value: "123 Main Street" },
    });
    fireEvent.change(screen.getByLabelText("City"), {
      target: { value: "Portland" },
    });
    fireEvent.change(screen.getByLabelText("State"), {
      target: { value: "OR" },
    });
    fireEvent.change(screen.getByLabelText("ZIP code"), {
      target: { value: "97201" },
    });
    fireEvent.click(
      screen.getByLabelText("I agree to the terms and conditions."),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Submit application" }),
    );

    await waitFor(() => {
      expect(setDoc).toHaveBeenCalledWith(
        "partner-doc",
        expect.objectContaining({
          firstName: "Alex",
          lastName: "Rivera",
          storeHours: "Mon-Fri | 9:00 AM – 5:00 PM",
        }),
      );
    });
  });

  it("prevents a customer account from also registering as a partner", async () => {
    getDoc
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({ exists: () => true });

    render(
      <MemoryRouter>
        <PartnerRegister />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(/already has a customer account/i),
    ).toBeInTheDocument();
    expect(signOut).toHaveBeenCalled();
    expect(setDoc).not.toHaveBeenCalled();
  });

  it("does not allow a customer email to create a second partner account", async () => {
    let authStateCallback;
    onAuthStateChanged.mockImplementation((_auth, callback) => {
      authStateCallback = callback;
      return jest.fn();
    });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ accountType: "customer" }),
    });

    render(
      <MemoryRouter>
        <PartnerRegister />
      </MemoryRouter>,
    );

    await act(async () => {
      await authStateCallback(null);
    });
    await screen.findByLabelText("First name");
    fireEvent.change(screen.getByLabelText(/Name of Business/), {
      target: { value: "Main Street Shop" },
    });
    fireEvent.change(screen.getByLabelText("First name"), {
      target: { value: "Alex" },
    });
    fireEvent.change(screen.getByLabelText("Last name"), {
      target: { value: "Rivera" },
    });
    fireEvent.change(screen.getByRole("textbox", { name: /Business phone/ }), {
      target: { value: "555-555-0100" },
    });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "customer@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Street address"), {
      target: { value: "123 Main Street" },
    });
    fireEvent.change(screen.getByLabelText("City"), {
      target: { value: "Portland" },
    });
    fireEvent.change(screen.getByLabelText("State"), {
      target: { value: "OR" },
    });
    fireEvent.change(screen.getByLabelText("ZIP code"), {
      target: { value: "97201" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "SecurePass123!" },
    });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "SecurePass123!" },
    });
    fireEvent.click(
      screen.getByLabelText("I agree to the terms and conditions."),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Submit application" }),
    );

    expect(
      await screen.findByText(/already has a customer account/i),
    ).toBeInTheDocument();
    expect(createUserWithEmailAndPassword).not.toHaveBeenCalled();
    expect(setDoc).not.toHaveBeenCalled();
  });

  it("directs a Google user with an existing partner profile to shared Google login", async () => {
    const googleUser = {
      ...registeredUser,
      providerData: [{ providerId: "google.com" }],
    };
    onAuthStateChanged.mockImplementation((_auth, callback) => {
      void callback(googleUser);
      return jest.fn();
    });
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ accountType: "partner" }),
    });

    render(
      <MemoryRouter>
        <PartnerRegister />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(/choose the Google account originally used/i),
    ).toBeInTheDocument();
    expect(signOut).toHaveBeenCalled();
    expect(setDoc).not.toHaveBeenCalled();
  });

  it("uses Google signup to prefill the partner contact name and email", async () => {
    let authStateCallback;
    onAuthStateChanged.mockImplementation((_auth, callback) => {
      authStateCallback = callback;
      return jest.fn();
    });
    const googleUser = {
      uid: "google-partner-user",
      email: "alex@example.com",
      displayName: "Alex Rivera",
    };
    signInWithPopup.mockResolvedValue({ user: googleUser });

    render(
      <MemoryRouter>
        <PartnerRegister />
      </MemoryRouter>,
    );

    await act(async () => {
      await authStateCallback(null);
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Sign up with Google/i }),
    );

    await waitFor(() => {
      expect(screen.getByLabelText("First name")).toHaveValue("Alex");
      expect(screen.getByLabelText("Last name")).toHaveValue("Rivera");
      expect(screen.getByLabelText("Email")).toHaveValue("alex@example.com");
    });

    expect(screen.getByLabelText(/Name of Business/)).toHaveValue("");
    expect(screen.getByRole("textbox", { name: /Business phone/ })).toHaveValue(
      "",
    );
    expect(screen.getByLabelText("Street address")).toHaveValue("");
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
    expect(GoogleAuthProvider).toHaveBeenCalled();
    expect(signInWithPopup).toHaveBeenCalled();
  });
});
