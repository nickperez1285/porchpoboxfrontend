import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import PortalAccessRoute from "./PortalAccessRoute";

const Location = () => {
  const location = useLocation();
  return <p>Current route: {location.pathname}</p>;
};

const renderPortalRoute = ({ allowedRole, ...roleProps }) =>
  render(
    <MemoryRouter initialEntries={["/requested-portal"]}>
      <Routes>
        <Route
          path="/requested-portal"
          element={
            <PortalAccessRoute
              allowedRole={allowedRole}
              authLoading={false}
              {...roleProps}
            >
              <p>{allowedRole} portal content</p>
            </PortalAccessRoute>
          }
        />
        <Route path="*" element={<Location />} />
      </Routes>
    </MemoryRouter>,
  );

describe("PortalAccessRoute", () => {
  it("allows customers only into the customer portal", () => {
    renderPortalRoute({
      allowedRole: "customer",
      hasUserProfile: true,
      isAdmin: false,
      partnerProfile: null,
      user: { uid: "customer-1" },
    });

    expect(screen.getByText("customer portal content")).toBeInTheDocument();
  });

  it("sends a customer away from the partner portal", () => {
    renderPortalRoute({
      allowedRole: "partner",
      hasUserProfile: true,
      isAdmin: false,
      partnerProfile: null,
      user: { uid: "customer-1" },
    });

    expect(screen.getByText("Current route: /profile")).toBeInTheDocument();
  });

  it("sends a customer away from the admin portal", () => {
    renderPortalRoute({
      allowedRole: "admin",
      hasUserProfile: true,
      isAdmin: false,
      partnerProfile: null,
      user: { uid: "customer-1" },
    });

    expect(screen.getByText("Current route: /profile")).toBeInTheDocument();
  });

  it("allows partners into the partner portal", () => {
    renderPortalRoute({
      allowedRole: "partner",
      hasUserProfile: false,
      isAdmin: false,
      partnerProfile: { uid: "partner-1" },
      user: { uid: "partner-1" },
    });

    expect(screen.getByText("partner portal content")).toBeInTheDocument();
  });

  it("sends a partner away from the customer portal", () => {
    renderPortalRoute({
      allowedRole: "customer",
      hasUserProfile: false,
      isAdmin: false,
      partnerProfile: { uid: "partner-1" },
      user: { uid: "partner-1" },
    });

    expect(screen.getByText("Current route: /partner")).toBeInTheDocument();
  });

  it("sends a partner away from the admin portal", () => {
    renderPortalRoute({
      allowedRole: "admin",
      hasUserProfile: false,
      isAdmin: false,
      partnerProfile: { uid: "partner-1" },
      user: { uid: "partner-1" },
    });

    expect(screen.getByText("Current route: /partner")).toBeInTheDocument();
  });

  it("sends an admin away from customer and partner portals", () => {
    for (const allowedRole of ["customer", "partner"]) {
      const { unmount } = renderPortalRoute({
        allowedRole,
        hasUserProfile: true,
        isAdmin: true,
        partnerProfile: null,
        user: { uid: "admin-1" },
      });

      expect(screen.getByText("Current route: /admin")).toBeInTheDocument();
      unmount();
    }
  });

  it("allows admins into the admin portal", () => {
    renderPortalRoute({
      allowedRole: "admin",
      hasUserProfile: true,
      isAdmin: true,
      partnerProfile: null,
      user: { uid: "admin-1" },
    });

    expect(screen.getByText("admin portal content")).toBeInTheDocument();
  });

  it("sends unauthenticated visitors to the shared account login", () => {
    renderPortalRoute({
      allowedRole: "customer",
      hasUserProfile: false,
      isAdmin: false,
      partnerProfile: null,
      user: null,
    });

    expect(screen.getByText("Current route: /account")).toBeInTheDocument();
  });
});
