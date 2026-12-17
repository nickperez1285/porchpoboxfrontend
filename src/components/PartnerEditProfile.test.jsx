import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PartnerEditProfile from "./PartnerEditProfile";
import { auth } from "../firebase";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updateEmail,
  updatePassword,
} from "firebase/auth";
import { doc, updateDoc } from "firebase/firestore";

jest.mock("../firebase", () => ({
  auth: {
    currentUser: {
      email: "partner@example.com",
      providerData: [{ providerId: "password" }],
    },
  },
  db: {},
}));

jest.mock("firebase/auth", () => ({
  EmailAuthProvider: {
    credential: jest.fn(() => "password-credential"),
  },
  reauthenticateWithCredential: jest.fn(),
  updateEmail: jest.fn(),
  updatePassword: jest.fn(),
}));

jest.mock("firebase/firestore", () => ({
  doc: jest.fn(),
  updateDoc: jest.fn(),
}));

jest.mock("./StoreHoursScrollPicker", () => {
  const React = require("react");
  return {
    __esModule: true,
    DEFAULT_STORE_HOURS: "Mon-Fri | 9:00 AM – 5:00 PM",
    default: ({ value, onChange }) =>
      React.createElement("input", {
        "aria-label": "Store hours",
        value,
        onChange: (event) => onChange(event.target.value),
      }),
  };
});

describe("PartnerEditProfile", () => {
  const renderEditProfile = (userOverrides = {}) => {
    const user = {
      uid: "partner-1",
      email: "partner@example.com",
      providerData: [{ providerId: "password" }],
      ...userOverrides,
    };

    return render(
      <MemoryRouter>
        <PartnerEditProfile
          user={user}
          partnerProfile={{
            id: "partner-1",
            businessName: "Main Street Shop",
            phoneNumber: "555-0100",
            streetAddress: "1 Main Street",
            city: "Portland",
            state: "OR",
            zipCode: "97201",
          }}
        />
      </MemoryRouter>,
    );
  };

  beforeEach(() => {
    jest.clearAllMocks();
    doc.mockReturnValue("partner-doc");
    EmailAuthProvider.credential.mockReturnValue("password-credential");
    updateDoc.mockResolvedValue(undefined);
    updateEmail.mockResolvedValue(undefined);
    reauthenticateWithCredential.mockResolvedValue(undefined);
    updatePassword.mockResolvedValue(undefined);
  });

  it("saves business and location fields together", async () => {
    renderEditProfile();

    fireEvent.change(screen.getByLabelText("Business name"), {
      target: { value: "Updated Shop" },
    });
    fireEvent.change(screen.getByLabelText("Phone number"), {
      target: { value: "555-0199" },
    });
    fireEvent.change(screen.getByLabelText("Street address"), {
      target: { value: "99 Main Street" },
    });
    fireEvent.change(screen.getByLabelText("Store hours"), {
      target: {
        value: "Tue-Thu | 9:00 AM – 12:00 PM; 1:00 PM – 5:00 PM",
      },
    });

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => {
      expect(updateDoc).toHaveBeenCalledWith(
        "partner-doc",
        expect.objectContaining({
          businessName: "Updated Shop",
          phoneNumber: "555-0199",
          streetAddress: "99 Main Street",
          city: "Portland",
          state: "OR",
          zipCode: "97201",
          storeHours: "Tue-Thu | 9:00 AM – 12:00 PM; 1:00 PM – 5:00 PM",
        }),
      );
    });
  });

  it("reauthenticates before updating an email/password partner's password", async () => {
    renderEditProfile();

    fireEvent.change(screen.getByLabelText("Current password"), {
      target: { value: "old-password" },
    });
    fireEvent.change(screen.getByLabelText("New password"), {
      target: { value: "new-password" },
    });
    fireEvent.change(screen.getByLabelText("Confirm new password"), {
      target: { value: "new-password" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Update password" }));

    await waitFor(() => {
      expect(EmailAuthProvider.credential).toHaveBeenCalledWith(
        "partner@example.com",
        "old-password",
      );
      expect(reauthenticateWithCredential).toHaveBeenCalledWith(
        auth.currentUser,
        "password-credential",
      );
      expect(updatePassword).toHaveBeenCalledWith(
        auth.currentUser,
        "new-password",
      );
    });
  });

  it("does not update the password when confirmation does not match", async () => {
    renderEditProfile();

    fireEvent.change(screen.getByLabelText("Current password"), {
      target: { value: "old-password" },
    });
    fireEvent.change(screen.getByLabelText("New password"), {
      target: { value: "new-password" },
    });
    fireEvent.change(screen.getByLabelText("Confirm new password"), {
      target: { value: "different-password" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Update password" }));

    expect(await screen.findByText("The new passwords do not match.")).toBeInTheDocument();
    expect(reauthenticateWithCredential).not.toHaveBeenCalled();
    expect(updatePassword).not.toHaveBeenCalled();
  });

  it("explains that Google accounts manage passwords through Google", () => {
    renderEditProfile({
      providerData: [{ providerId: "google.com" }],
    });

    expect(screen.queryByLabelText("Current password")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Google Account security" })).toHaveAttribute(
      "href",
      "https://myaccount.google.com/security",
    );
  });
});
