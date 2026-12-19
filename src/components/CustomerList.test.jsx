import React from "react";
import { act, render, screen, waitFor, fireEvent } from "@testing-library/react";
import CustomerList from "./CustomerList";
import {
  collection,
  doc,
  onSnapshot,
  getDoc,
  getDocs,
} from "firebase/firestore";
import { apiPost } from "../utils/apiClient";

jest.mock("../firebase", () => ({
  db: { __name: "mock-db" },
  auth: {
    currentUser: {
      getIdToken: jest.fn().mockResolvedValue("test-token"),
    },
  },
}));

jest.mock("firebase/firestore", () => ({
  collection: jest.fn(),
  doc: jest.fn(),
  onSnapshot: jest.fn(),
  getDoc: jest.fn(),
  getDocs: jest.fn(),
  query: jest.fn(),
  where: jest.fn(),
  orderBy: jest.fn(),
}));

jest.mock("../utils/apiClient", () => ({
  apiPost: jest.fn(),
}));

const createDoc = (id, data) => ({
  id,
  data: () => data,
});

describe("CustomerList", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    window.confirm = jest.fn(() => true);
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true }),
        text: () => Promise.resolve(""),
      }),
    );
    apiPost.mockResolvedValue({
      ok: true,
      text: () => Promise.resolve(""),
    });

    getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ status: "trial", name: "Default User", email: "default@test.com" }),
    });
    getDocs.mockResolvedValue({ docs: [] });

    collection.mockImplementation((...segments) =>
      segments
        .map((segment) => (typeof segment === "string" ? segment : "mock-db"))
        .join("/"),
    );
    doc.mockImplementation((...segments) =>
      segments
        .map((segment) => (typeof segment === "string" ? segment : "mock-db"))
        .join("/"),
    );
  });

  const renderCustomerList = (overrides = {}) => {
    const defaults = {
      count: 1, totalReceived: 1, totalPickedUp: 0,
      name: "Default User", email: "default@test.com",
    };
    return {
      ...defaults,
      ...overrides,
    };
  };

  const setupListWithUser = (userOverrides, userDetailsData) => {
    const userData = renderCustomerList(userOverrides);
    onSnapshot.mockImplementation((target, onNext) => {
      onNext({ docs: [createDoc("u1", userData)] });
      return jest.fn();
    });
    getDoc.mockResolvedValue({
      id: "u1",
      exists: () => true,
      data: () => userDetailsData || { status: userData.status || "" },
    });
  };

  it("shows yellow background for trial user", async () => {
    setupListWithUser(
      { name: "Trial User", email: "trial@test.com" },
      { status: "trial" },
    );

    render(
      <CustomerList vendorId="partner-1" partnerLocationName="Main Street" />,
    );

    expect(
      screen.getByRole("link", { name: /Check In Packages/i }),
    ).toHaveAttribute("href", "/partner/package-check-in");

    const userEl = await screen.findByText("Trial User");
    const row = userEl.closest("li");
    // Wait for userDetails to load and re-render
    await waitFor(() => {
      expect(row).toHaveStyle("border-left-color: #e7b84b");
    });
    expect(screen.getByText("Trial / renewal")).toBeInTheDocument();
  });

  it("shows when a customer requested package pickup", async () => {
    setupListWithUser({
      name: "Pickup Customer",
      email: "pickup@test.com",
      pickupRequestStatus: "pending",
    });

    render(
      <CustomerList vendorId="partner-1" partnerLocationName="Main Street" />,
    );

    expect(
      await screen.findByText("Ready for pickup"),
    ).toBeInTheDocument();
  });

  it("shows yellow background for active status with no subscription", async () => {
    setupListWithUser(
      { name: "Expired User", email: "expired@test.com", status: "active" },
      { status: "active" },
    );

    render(
      <CustomerList vendorId="partner-1" partnerLocationName="Main Street" />,
    );

    const userEl = await screen.findByText("Expired User");
    const row = userEl.closest("li");
    await waitFor(() => {
      expect(row).toHaveStyle("border-left-color: #e7b84b");
    });
  });

  it("shows green background for active user with valid subscription", async () => {
    const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    setupListWithUser(
      { name: "Active Subscriber", email: "active@test.com", status: "active" },
      {
        status: "active",
        stripeSubscriptionId: "sub_123",
        subscriptionEndsAt: futureDate,
      },
    );

    render(
      <CustomerList vendorId="partner-1" partnerLocationName="Main Street" />,
    );

    const userEl = await screen.findByText("Active Subscriber");
    const row = userEl.closest("li");
    await waitFor(() => {
      expect(row).toHaveStyle("border-left-color: #4b9b69");
    });
    expect(screen.getAllByText("Active subscription").length).toBeGreaterThan(0);
  });

  it("shows pink background for user with unknown status", async () => {
    setupListWithUser(
      { name: "Unknown User", email: "unknown@test.com" },
      {},
    );

    render(
      <CustomerList vendorId="partner-1" partnerLocationName="Main Street" />,
    );

    const userEl = await screen.findByText("Unknown User");
    const row = userEl.closest("li");
    await waitFor(() => {
      expect(row).toHaveStyle("border-left-color: #e28b84");
    });
  });

  it("does not show a customer's address or internal user ID in expanded info", async () => {
    setupListWithUser(
      { name: "Private Info Customer", email: "private@example.com" },
      {
        status: "trial",
        email: "private@example.com",
        streetAddress: "123 Private Street",
        city: "Portland",
        state: "OR",
        zipCode: "97201",
      },
    );

    render(
      <CustomerList vendorId="partner-1" partnerLocationName="Main Street" />,
    );

    await screen.findByText("Private Info Customer");
    fireEvent.click(screen.getByRole("button", { name: "Info" }));

    expect(screen.getByText(/private@example\.com/)).toBeInTheDocument();
    expect(screen.queryByText(/Address:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/User ID:/i)).not.toBeInTheDocument();
    expect(screen.queryByText("123 Private Street")).not.toBeInTheDocument();
    expect(screen.queryByText("u1")).not.toBeInTheDocument();
  });

  it("preserves a zero-count package history document after the last package is delivered", async () => {
    const onPackagesDelivered = jest.fn();

    let packageSnapshotListener;

    onSnapshot.mockImplementation((target, onNext) => {
      packageSnapshotListener = onNext;
      onNext({
        docs: [
          createDoc("user-1", {
            count: 1,
            totalReceived: 1,
            totalPickedUp: 0,
            name: "Casey Customer",
            email: "casey@example.com",
            status: "trial",
          }),
        ],
      });

      return jest.fn();
    });

    render(
      <CustomerList
        vendorId="partner-1"
        partnerLocationName="Main Street"
        onPackagesDelivered={onPackagesDelivered}
      />,
    );

    expect(await screen.findByText("Casey Customer")).toBeInTheDocument();

    const checkbox = screen.getByRole("checkbox");
    fireEvent.click(checkbox);

    const deliverBtn = await screen.findByRole("button", {
      name: /mark selected as picked up \(1\)/i,
    });
    fireEvent.click(deliverBtn);

    await waitFor(() => {
      expect(apiPost).toHaveBeenCalledWith(
        "/api/notifications/package-delivery",
        expect.objectContaining({
          partnerId: "partner-1",
          partnerName: "Main Street",
          recipients: [
            {
              id: "user-1",
              name: "Casey Customer",
              email: "casey@example.com",
              packageCount: 1,
            },
          ],
        }),
      );
    });

    await waitFor(() => {
      expect(onPackagesDelivered).toHaveBeenCalledWith(1);
    });

    act(() => {
      packageSnapshotListener({
        docs: [
          createDoc("user-1", {
            count: 0,
            totalReceived: 1,
            totalPickedUp: 1,
            holdForResubscribe: false,
          }),
        ],
      });
    });

    await waitFor(() => {
      expect(
        screen.getByText(
          "No customers currently have packages checked in at this partner location.",
        ),
      ).toBeInTheDocument();
    });
  });

  it("lets a partner select all customers and deliver a partial package count", async () => {
    const onPackagesDelivered = jest.fn();
    onSnapshot.mockImplementation((target, onNext) => {
      onNext({
        docs: [
          createDoc("user-1", {
            count: 3,
            name: "Casey Customer",
            email: "casey@example.com",
          }),
          createDoc("user-2", {
            count: 2,
            name: "Riley Customer",
            email: "riley@example.com",
          }),
        ],
      });
      return jest.fn();
    });

    render(
      <CustomerList
        vendorId="partner-1"
        partnerLocationName="Main Street"
        onPackagesDelivered={onPackagesDelivered}
      />,
    );

    await screen.findByText("Casey Customer");
    fireEvent.click(screen.getByRole("button", { name: "Select all customers" }));
    fireEvent.change(
      screen.getByRole("spinbutton", {
        name: "Packages to deliver for Casey Customer",
      }),
      { target: { value: "2" } },
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: "Mark Selected as Picked Up (2)",
      }),
    );

    await waitFor(() => {
      expect(apiPost).toHaveBeenCalledWith(
        "/api/notifications/package-delivery",
        expect.objectContaining({
          recipients: [
            {
              id: "user-1",
              name: "Casey Customer",
              email: "casey@example.com",
              packageCount: 2,
            },
            {
              id: "user-2",
              name: "Riley Customer",
              email: "riley@example.com",
              packageCount: 2,
            },
          ],
        }),
      );
    });
    expect(window.confirm).toHaveBeenCalledWith(
      "Deliver 4 package(s) for 2 customer(s)?",
    );
    await waitFor(() => {
      expect(onPackagesDelivered).toHaveBeenCalledWith(4);
    });
  });
});
