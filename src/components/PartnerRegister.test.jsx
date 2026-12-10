import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import {
  onAuthStateChanged,
  updateProfile,
} from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import PartnerRegister from "./PartnerRegister";

jest.mock("../firebase", () => ({ auth: {}, db: {} }));
jest.mock("../config/api", () => ({ getApiUrl: (path) => path }));
jest.mock("firebase/auth", () => ({
  createUserWithEmailAndPassword: jest.fn(),
  onAuthStateChanged: jest.fn(),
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
    DEFAULT_STORE_HOURS: "Monday-Friday, 9 AM-5 PM",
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
    global.fetch = jest.fn().mockResolvedValue({ ok: true });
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
        }),
      );
    });
  });
});
