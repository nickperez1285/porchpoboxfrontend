import React from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { BrowserRouter as Router } from "react-router-dom";
import Profile from "./Profile";
import { auth } from "../firebase";
import { apiPost } from "../utils/apiClient";
import { collection, doc, getDoc, onSnapshot } from "firebase/firestore";

// Mock Firebase modules
jest.mock("../firebase", () => ({
  auth: {
    currentUser: {
      uid: "test-uid",
      displayName: "Test User",
      email: "test@example.com",
    },
  },
  db: { __name: "mock-db" },
}));

jest.mock("firebase/firestore", () => ({
  collection: jest.fn(),
  doc: jest.fn(),
  onSnapshot: jest.fn(),
  getDoc: jest.fn(),
}));
jest.mock("../utils/apiClient", () => ({ apiPost: jest.fn() }));

// Mock react-router-dom's useNavigate
const mockNavigate = jest.fn();
jest.mock("react-router-dom", () => ({
  ...jest.requireActual("react-router-dom"),
  useNavigate: () => mockNavigate,
}));

describe("Profile Component", () => {
  let mockOnSnapshot;
  let mockUnsubscribe;
  let consoleErrorSpy;

  beforeEach(() => {
    window.localStorage.clear();
    // Reset mocks before each test
    mockNavigate.mockClear();
    mockOnSnapshot = onSnapshot;
    onSnapshot.mockClear();
    doc.mockClear();
    collection.mockClear();
    getDoc.mockResolvedValue({ exists: () => false });
    apiPost.mockReset();
    apiPost.mockResolvedValue({
      ok: true,
      json: async () => ({ success: true }),
    });

    // Mock onSnapshot and its unsubscribe function
    mockUnsubscribe = jest.fn();
    onSnapshot.mockImplementation((_ref, callback) => {
      // Default behavior: call the callback with an empty snapshot
      if (_ref === "user-doc") {
        callback({ exists: () => true, data: () => ({}) });
      } else {
        callback({ docs: [] });
      }
      return mockUnsubscribe;
    });

    doc.mockReturnValue("user-doc");
    collection.mockReturnValue("history-collection");

    // Spy on console.error to catch and potentially assert on errors
    consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore(); // Restore original console.error
  });

  const renderProfile = (user = auth.currentUser) => {
    return render(
      <Router>
        <Profile user={user} />
      </Router>,
    );
  };

  test("displays user profile information", async () => {
    const mockUserData = {
      name: "Test User",
      email: "test@example.com",
      status: "active",
      subscribedAt: new Date(),
      subscriptionEndsAt: new Date(Date.now() + 86400000 * 30), // 30 days from now
      prefLocation: {
        id: "partner123",
        businessName: "Test Partner",
        partnerContactName: "Alex Rivera",
        streetAddress: "123 Main St",
        city: "Anytown",
        state: "CA",
        zipCode: "12345",
        status: "accepted",
      },
      referralCode: "TESTCODE",
      packagesDelivered: 5,
    };

    // Mock onSnapshot for the user profile document
    mockOnSnapshot.mockImplementationOnce((_ref, callback) => {
      callback({
        exists: () => true,
        data: () => mockUserData,
      });
      return mockUnsubscribe;
    });

    // Mock onSnapshot for package history (empty for this test)
    mockOnSnapshot.mockImplementationOnce((_ref, callback) => {
      callback({ docs: [] });
      return mockUnsubscribe;
    });

    const { unmount } = renderProfile();

    expect(screen.getAllByText("Test User").length).toBeGreaterThan(0);
    expect(screen.getByText("test@example.com")).toBeInTheDocument();
    expect(screen.getAllByText(/Test Partner/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/123 Main St/i).length).toBeGreaterThan(0);
    expect(screen.getByText("Alex Rivera")).toBeInTheDocument();
    expect(
      screen
        .getByText("Your Package Delivery Address")
        .closest(".profile-address-card")
        .querySelector(".address-visual-box")
        .firstElementChild,
    ).toHaveTextContent("Alex Rivera");
    expect(screen.getByText("Accepted by partner")).toBeInTheDocument();
    expect(screen.getByText("TESTCODE")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument(); // Packages Delivered

    unmount();

    // Check if unsubscribe is called on unmount
    expect(mockUnsubscribe).toHaveBeenCalledTimes(2); // One for profile, one for package history
  });

  test("prompts an expired trial user to subscribe to continue", async () => {
    mockOnSnapshot.mockImplementationOnce((_ref, callback) => {
      callback({
        exists: () => true,
        data: () => ({
          name: "Test User",
          status: "inactive",
          packagesCheckedIn: 1,
          packagesDelivered: 1,
          subscribedAt: null,
          referralCode: "TRIAL26",
          prefLocation: {
            id: "partner123",
            businessName: "Trial Partner",
            status: "accepted",
          },
        }),
      });
      return mockUnsubscribe;
    });
    mockOnSnapshot.mockImplementationOnce((_ref, callback) => {
      callback({ docs: [] });
      return mockUnsubscribe;
    });

    renderProfile();

    expect(
      screen.getByRole("heading", {
        name: /If you would like to continue using our services, please subscribe now/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "View subscription plans" }),
    ).toHaveAttribute("href", "/plans");
    expect(screen.getByText("Package History")).toBeInTheDocument();
    expect(screen.getByText("TRIAL26")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Settings/i })).toBeInTheDocument();
    expect(
      screen.queryByText("Your Package Delivery Address"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Preferred Location")).not.toBeInTheDocument();
    expect(screen.queryByText("Trial Partner")).not.toBeInTheDocument();
  });

  test("does not show the trial-ended prompt until the first package is picked up", async () => {
    let profileListener;
    mockOnSnapshot.mockImplementationOnce((_ref, callback) => {
      profileListener = callback;
      callback({
        exists: () => true,
        data: () => ({
          name: "Test User",
          status: "inactive",
          packagesCheckedIn: 1,
          packagesDelivered: 0,
          subscribedAt: null,
        }),
      });
      return mockUnsubscribe;
    });
    mockOnSnapshot.mockImplementationOnce((_ref, callback) => {
      callback({ docs: [] });
      return mockUnsubscribe;
    });

    renderProfile();

    expect(await screen.findByText("My Profile")).toBeInTheDocument();
    expect(screen.queryByText("Your trial has ended")).not.toBeInTheDocument();

    act(() => {
      profileListener({
        exists: () => true,
        data: () => ({
          name: "Test User",
          status: "inactive",
          packagesCheckedIn: 1,
          packagesDelivered: 1,
          subscribedAt: null,
        }),
      });
    });

    expect(screen.getByText("Your trial has ended")).toBeInTheDocument();
  });

  test("handles Firebase permission error for package history gracefully", async () => {
    const mockUserData = {
      name: "Test User",
      email: "test@example.com",
      status: "active",
    };

    // Mock onSnapshot for the user profile document (success)
    mockOnSnapshot.mockImplementationOnce((_ref, callback) => {
      callback({
        exists: () => true,
        data: () => mockUserData,
      });
      return mockUnsubscribe;
    });

    // Mock onSnapshot for package history (error scenario)
    mockOnSnapshot.mockImplementationOnce((_ref, callback, errorCallback) => {
      const firebaseError = new Error("Missing or insufficient permissions.");
      firebaseError.code = "permission-denied"; // Simulate FirebaseError code
      errorCallback(firebaseError);
      return mockUnsubscribe;
    });

    const { unmount } = renderProfile();

    await waitFor(() => {
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        "CRITICAL: Permission denied reading packageHistory. Check /users/{userId}/packageHistory rule.",
        expect.any(Error),
      );
    });

    expect(screen.getByText("No package history yet.")).toBeInTheDocument();
    expect(screen.queryByText("Loading...")).not.toBeInTheDocument();
  });

  test("shows dismissible setup instructions when prefLocation is not set", async () => {
    const mockUserData = {
      name: "Test User",
      email: "test@example.com",
      status: "active",
      prefLocation: null,
    };

    mockOnSnapshot.mockImplementationOnce((_ref, callback) => {
      callback({ exists: () => true, data: () => mockUserData });
      return mockUnsubscribe;
    });
    mockOnSnapshot.mockImplementationOnce((_ref, callback) => {
      callback({ docs: [] });
      return mockUnsubscribe;
    });

    const { unmount } = renderProfile();

    expect(
      screen.getByText("Getting Started"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "How to set up your Porch P.O. Box delivery address",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Choose your preferred Porch P.O. Box location."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Check for verification from your partner that you have been accepted as their client by email or on your user page.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Your new Porch P.O. Box shipping address and contact information will be shown after your partner has accepted you.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "When shipping to your partner, put your name, c/o Porch P.O. Box, and the partner address.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Await notification that your package has arrived.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Pick up your package during the listed partner hours.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Select Location" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "Hide these instructions from my profile",
      }),
    );

    expect(
      screen.queryByText("How to set up your Porch P.O. Box delivery address"),
    ).not.toBeInTheDocument();
    expect(
      window.localStorage.getItem(
        "porchpobox:profile-location-instructions-hidden:test-uid",
      ),
    ).toBe("true");

    unmount();
    renderProfile();
    expect(
      screen.queryByText("How to set up your Porch P.O. Box delivery address"),
    ).not.toBeInTheDocument();
  });

  test("partner name is displayed in the delivery address card", async () => {
    const mockUserData = {
      name: "Test User",
      email: "test@example.com",
      status: "active",
      prefLocation: {
        id: "partner123",
        businessName: "Test Partner",
        streetAddress: "123 Main St",
        city: "Anytown",
        state: "CA",
        zipCode: "12345",
      },
    };

    mockOnSnapshot.mockImplementationOnce((_ref, callback) => {
      callback({ exists: () => true, data: () => mockUserData });
      return mockUnsubscribe;
    });
    mockOnSnapshot.mockImplementationOnce((_ref, callback) => {
      callback({ docs: [] });
      return mockUnsubscribe;
    });

    renderProfile();

    expect(screen.getAllByText("Test Partner").length).toBeGreaterThan(0);
  });

  test("package history item links to partner page", async () => {
    const mockUserData = {
      name: "Test User",
      email: "test@example.com",
      status: "active",
      prefLocation: { id: "p1", businessName: "Shop" },
    };

    mockOnSnapshot.mockImplementationOnce((_ref, callback) => {
      callback({ exists: () => true, data: () => mockUserData });
      return mockUnsubscribe;
    });
    mockOnSnapshot.mockImplementationOnce((_ref, callback) => {
      callback({
        docs: [
          {
            id: "partner-abc",
            data: () => ({
              partnerId: "partner-abc",
              partnerName: "ABC Store",
              currentWaiting: 2,
              totalReceived: 5,
              totalPickedUp: 3,
            }),
          },
        ],
      });
      return mockUnsubscribe;
    });

    renderProfile();

    await waitFor(() => {
      const packageItem = screen.getByText(/ABC Store/);
      const packageLink = packageItem.closest("a");
      expect(packageLink).toHaveAttribute("href", "/partner/partner-abc");
      const packageCard = packageLink.closest(".package-item");
      expect(within(packageCard).getByText("Received")).toBeInTheDocument();
      expect(within(packageCard).getByText("5")).toBeInTheDocument();
      expect(within(packageCard).getByText("Picked Up")).toBeInTheDocument();
      expect(within(packageCard).getByText("3")).toBeInTheDocument();
      expect(within(packageCard).getByText("Waiting")).toBeInTheDocument();
      expect(within(packageCard).getByText("2")).toBeInTheDocument();
    });
  });

  test("notifies the partner when the customer is ready for pickup", async () => {
    mockOnSnapshot.mockImplementationOnce((_ref, callback) => {
      callback({
        exists: () => true,
        data: () => ({
          name: "Test User",
          prefLocation: {
            id: "partner-abc",
            businessName: "ABC Store",
            status: "accepted",
          },
        }),
      });
      return mockUnsubscribe;
    });
    mockOnSnapshot.mockImplementationOnce((_ref, callback) => {
      callback({
        docs: [
          {
            id: "partner-abc",
            data: () => ({
              partnerName: "ABC Store",
              currentWaiting: 1,
              totalReceived: 1,
              totalPickedUp: 0,
            }),
          },
        ],
      });
      return mockUnsubscribe;
    });
    getDoc.mockResolvedValue({
      exists: () => true,
      id: "partner-abc",
      data: () => ({
        businessName: "ABC Store",
        storeHours: "Mon-Fri | 9:00 AM – 5:00 PM",
      }),
    });

    renderProfile();
    await screen.findByRole("option", { name: "10:30 AM" });
    fireEvent.change(
      screen.getByLabelText("Planned pickup time"),
      { target: { value: "10:30" } },
    );
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Notify partner I’m picking up",
      }),
    );

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(
        "/api/notifications/pickup-request",
        { partnerId: "partner-abc", pickupTime: "10:30" },
      ),
    );
    expect(
      await screen.findByText(
        "The partner has been notified that you are coming for pickup.",
      ),
    ).toBeInTheDocument();
  });

  test("notifies the customer when new packages arrive after the initial load", async () => {
    let packageHistoryListener;
    mockOnSnapshot.mockImplementation((_ref, callback) => {
      if (_ref === "user-doc") {
        callback({
          exists: () => true,
          data: () => ({
            status: "active",
            prefLocation: { id: "partner-abc", businessName: "ABC Store" },
          }),
        });
      } else {
        packageHistoryListener = callback;
        callback({
          docs: [
            {
              id: "partner-abc",
              data: () => ({
                partnerName: "ABC Store",
                currentWaiting: 1,
                totalReceived: 1,
                totalPickedUp: 0,
              }),
            },
          ],
        });
      }
      return mockUnsubscribe;
    });

    renderProfile();

    expect(
      screen.queryByText("A new package just arrived"),
    ).not.toBeInTheDocument();

    act(() => {
      packageHistoryListener({
        docs: [
          {
            id: "partner-abc",
            data: () => ({
              partnerName: "ABC Store",
              currentWaiting: 3,
              totalReceived: 3,
              totalPickedUp: 0,
            }),
          },
        ],
      });
    });

    expect(
      screen.getByText("2 new packages just arrived"),
    ).toBeInTheDocument();
    expect(screen.getByText("Checked in at ABC Store.")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Dismiss new package notification",
      }),
    );
    expect(
      screen.queryByText("2 new packages just arrived"),
    ).not.toBeInTheDocument();
  });

  test("shows preferred partner information inline", async () => {
    const mockUserData = {
      name: "Test User",
      email: "test@example.com",
      status: "active",
      prefLocation: {
        id: "loc-456",
        businessName: "My Partner",
        status: "accepted",
      },
    };
    getDoc.mockResolvedValue({
      exists: () => true,
      id: "loc-456",
      data: () => ({
        businessName: "My Partner",
        firstName: "Alex",
        lastName: "Rivera",
        streetAddress: "123 Main St",
        city: "Portland",
        state: "OR",
        zipCode: "97201",
        phoneNumber: "555-0100",
        email: "partner@example.com",
        storeHours: "Mon-Fri 9-5",
      }),
    });

    mockOnSnapshot.mockImplementationOnce((_ref, callback) => {
      callback({ exists: () => true, data: () => mockUserData });
      return mockUnsubscribe;
    });
    mockOnSnapshot.mockImplementationOnce((_ref, callback) => {
      callback({ docs: [] });
      return mockUnsubscribe;
    });

    renderProfile();

    expect(await screen.findByText("123 Main St, Portland, OR, 97201")).toBeInTheDocument();
    expect(screen.getByText(/Contact: Alex Rivera/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "555-0100" })).toHaveAttribute(
      "href",
      "tel:555-0100",
    );
    expect(screen.getByRole("link", { name: "partner@example.com" })).toHaveAttribute(
      "href",
      "mailto:partner@example.com",
    );
    expect(screen.getByText("Hours: Mon-Fri 9-5")).toBeInTheDocument();
  });

  test("shows pending location status and hides the shipping address", async () => {
    mockOnSnapshot.mockImplementationOnce((_ref, callback) => {
      callback({
        exists: () => true,
        data: () => ({
          name: "Test User",
          email: "test@example.com",
          prefLocation: {
            id: "loc-456",
            businessName: "Pending Partner",
            streetAddress: "123 Main St",
            city: "Portland",
            state: "OR",
            email: "partner@example.com",
            status: "pending",
          },
        }),
      });
      return mockUnsubscribe;
    });
    mockOnSnapshot.mockImplementationOnce((_ref, callback) => {
      callback({ docs: [] });
      return mockUnsubscribe;
    });

    renderProfile();

    expect(
      await screen.findByText("Awaiting partner approval"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Select Location" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: "Change location" })[0],
    ).toHaveAttribute("href", "/profile/settings?highlight=location");
    expect(
      screen.getByRole("link", { name: "Contact partner" }),
    ).toHaveAttribute("href", "mailto:partner@example.com");
    expect(screen.queryByText("123 Main St, Portland, OR")).not.toBeInTheDocument();
  });

  test("reflects partner acceptance and rejection on the customer profile", async () => {
    let profileListener;
    mockOnSnapshot.mockImplementation((_ref, callback) => {
      if (_ref === "user-doc") {
        profileListener = callback;
        callback({
          exists: () => true,
          data: () => ({
            name: "Test User",
            email: "test@example.com",
            prefLocation: {
              id: "loc-456",
              businessName: "Pending Partner",
              streetAddress: "123 Main St",
              city: "Portland",
              state: "OR",
              status: "pending",
            },
          }),
        });
      } else {
        callback({ docs: [] });
      }
      return mockUnsubscribe;
    });

    renderProfile();

    expect(await screen.findByText("Pending partner approval")).toBeInTheDocument();
    expect(
      screen.getByText("How to set up your Porch P.O. Box delivery address"),
    ).toBeInTheDocument();
    expect(screen.queryByText("123 Main St, Portland, OR")).not.toBeInTheDocument();

    act(() => {
      profileListener({
        exists: () => true,
        data: () => ({
          name: "Test User",
          email: "test@example.com",
          prefLocation: {
            id: "loc-456",
            businessName: "Pending Partner",
            streetAddress: "123 Main St",
            city: "Portland",
            state: "OR",
            zipCode: "97201",
            status: "accepted",
          },
        }),
      });
    });

    expect(screen.getByText("Accepted by partner")).toBeInTheDocument();
    expect(
      screen.getByText("How to use your Porch P.O. Box delivery address"),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/123 Main St/).length).toBeGreaterThan(0);
    expect(screen.getByText("test@example.com")).toBeInTheDocument();

    act(() => {
      profileListener({
        exists: () => true,
        data: () => ({
          name: "Test User",
          email: "test@example.com",
          prefLocation: null,
          prefLocationRejectedAt: new Date(),
        }),
      });
    });

    expect(screen.queryByText("Accepted by partner")).not.toBeInTheDocument();
    expect(
      screen.getByText("How to set up your Porch P.O. Box delivery address"),
    ).toBeInTheDocument();
    expect(screen.getByText("Getting Started")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Select Location" })).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "Hide these instructions from my profile",
      }),
    );
    expect(
      screen.queryByText("How to set up your Porch P.O. Box delivery address"),
    ).not.toBeInTheDocument();
  });
});
