import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PartnerProfile from "./PartnerProfile";
import { getDocs } from "firebase/firestore";

jest.mock("../firebase", () => ({ auth: {}, db: {} }));
jest.mock("firebase/auth", () => ({ signOut: jest.fn() }));
jest.mock("firebase/firestore", () => ({
  collection: jest.fn(() => ({})),
  doc: jest.fn(() => ({})),
  getDocs: jest.fn(),
  query: jest.fn(() => ({})),
  updateDoc: jest.fn(),
  where: jest.fn(),
}));

describe("PartnerProfile", () => {
  beforeEach(() => {
    getDocs.mockResolvedValue({ docs: [] });
  });

  it("links business and location details to the shared edit form", () => {
    render(
      <MemoryRouter>
        <PartnerProfile
          user={{ uid: "partner-user", email: "partner+test@example.com" }}
          partnerProfile={{
            id: "partner-1",
            businessName: "Main Street Shop",
            firstName: "Alex",
            lastName: "Rivera",
          }}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("Alex Rivera")).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: "Edit business and location details",
      }),
    ).toHaveAttribute("href", "/partner/profile/edit");
    expect(
      screen.queryByRole("link", { name: "Change Password" }),
    ).not.toBeInTheDocument();
  });

  it("hides the internal partner ID and keeps the dashboard link", () => {
    render(
      <MemoryRouter>
        <PartnerProfile
          user={{ uid: "partner-user", email: "partner@example.com" }}
          partnerProfile={{ id: "partner-1", businessName: "Main Street Shop" }}
        />
      </MemoryRouter>,
    );

    expect(screen.queryByText("Partner ID")).not.toBeInTheDocument();
    expect(screen.queryByText("partner-user")).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Partner Dashboard" }),
    ).toHaveAttribute("href", "/partner");
  });
});
