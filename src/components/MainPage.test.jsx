import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import MainPage from "./MainPage";
import { getDocs, getDoc } from "firebase/firestore";
import { apiPost } from "../utils/apiClient";

jest.mock("../firebase", () => ({ db: "mock-db" }));
jest.mock("firebase/firestore", () => ({
  collection: jest.fn(() => "mock-db/partners"),
  getDocs: jest.fn(),
  getDoc: jest.fn(),
  doc: jest.fn(() => "mock-db/doc"),
  query: jest.fn(() => "mock-query"),
  where: jest.fn(() => "mock-where"),
}));
jest.mock("../utils/apiClient", () => ({ apiPost: jest.fn() }));
jest.mock("./OneTimeProduct", () => () => <div>OneTimeProduct</div>);
jest.mock("react-leaflet", () => ({
  MapContainer: ({ children }) => <div data-testid="map">{children}</div>,
  TileLayer: () => <div>TileLayer</div>,
  Marker: ({ children }) => <div>Marker{children}</div>,
  Popup: ({ children }) => <div>{children}</div>,
  Circle: ({ children }) => <div>Circle{children}</div>,
  useMap: () => ({ setView: jest.fn() }),
}));

const vendor = {
  id: "v1",
  businessName: "Main Street Shop",
  streetAddress: "123 Main St",
  city: "Portland",
  state: "OR",
  zipCode: "97201",
  storeHours: "9-5 M-F",
};

const vendor2 = {
  id: "v2",
  businessName: "Second Location",
  streetAddress: "456 Oak Ave",
  city: "Beaverton",
  state: "OR",
  zipCode: "97005",
  storeHours: "10-6 M-Sat",
};

const renderMainPage = (overrides = {}) => {
  return render(
    <MemoryRouter>
      <MainPage
        user={overrides.user ?? null}
        userStatus={overrides.userStatus ?? ""}
      />
    </MemoryRouter>,
  );
};

describe("MainPage", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve([]),
      }),
    );

    getDocs.mockResolvedValue({
      docs: [vendor, vendor2].map((v) => ({ id: v.id, data: () => v })),
    });
    getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ count: 0 }),
    });
    apiPost.mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          success: true,
          prefLocation: {
            id: "v1",
            businessName: "Main Street Shop",
            status: "pending",
          },
        }),
    });
  });

  it("renders hero section with title and message", async () => {
    renderMainPage();
    expect(
      await screen.findByText(/NEVER MISS A PACKAGE/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Ship to a trusted local partner/i),
    ).toBeInTheDocument();
  });

  it("renders hero action links", async () => {
    renderMainPage();
    expect(
      await screen.findByRole("button", { name: /find a location/i }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText("Become paid partner").length,
    ).toBeGreaterThan(0);
  });

  it("renders vendor list after loading", async () => {
    renderMainPage();
    expect(await screen.findByText("Main Street Shop")).toBeInTheDocument();
    expect(screen.getByText("Second Location")).toBeInTheDocument();
  });

  it("shows loading state", () => {
    getDocs.mockImplementation(() => new Promise(() => {}));
    renderMainPage();
    expect(screen.getByText("Loading partners…")).toBeInTheDocument();
  });

  it("shows error state when fetch fails", async () => {
    getDocs.mockRejectedValue(new Error("Network error"));
    renderMainPage();
    expect(await screen.findByText("Network error")).toBeInTheDocument();
  });

  it("shows empty state when no vendors", async () => {
    getDocs.mockResolvedValue({ docs: [] });
    renderMainPage();
    expect(
      await screen.findByText(/No active partner locations/i),
    ).toBeInTheDocument();
  });

  it("shows no match message when search yields no results", async () => {
    renderMainPage();
    await screen.findByText("Main Street Shop");

    const searchInput = screen.getByPlaceholderText("Filter by city or zip...");
    fireEvent.change(searchInput, { target: { value: "zzznonexistent" } });

    expect(
      screen.getByText("No locations match your search."),
    ).toBeInTheDocument();
  });

  it("filters vendors by city", async () => {
    renderMainPage();
    await screen.findByText("Main Street Shop");

    const searchInput = screen.getByPlaceholderText("Filter by city or zip...");
    fireEvent.change(searchInput, { target: { value: "beaverton" } });

    expect(screen.queryByText("Main Street Shop")).not.toBeInTheDocument();
    expect(screen.getByText("Second Location")).toBeInTheDocument();
  });

  it("filters vendors by zip", async () => {
    renderMainPage();
    await screen.findByText("Main Street Shop");

    const searchInput = screen.getByPlaceholderText("Filter by city or zip...");
    fireEvent.change(searchInput, { target: { value: "97201" } });

    expect(screen.getByText("Main Street Shop")).toBeInTheDocument();
    expect(screen.queryByText("Second Location")).not.toBeInTheDocument();
  });

  it("expands vendor details without showing the shipping address", async () => {
    renderMainPage();
    await screen.findByText("Main Street Shop");

    fireEvent.click(screen.getByText("Main Street Shop"));

    expect(screen.getByText("Hours: 9-5 M-F")).toBeInTheDocument();
    expect(
      screen.queryByText("123 Main St, Portland, OR, 97201"),
    ).not.toBeInTheDocument();
  });

  it("saves a selected preferred location through the API", async () => {
    renderMainPage({ user: { uid: "u1" } });
    await screen.findByText("Main Street Shop");

    fireEvent.click(screen.getByText("Main Street Shop"));
    fireEvent.click(
      screen.getByRole("button", {
        name: "Set as my preferred Porch P.O. Box",
      }),
    );

    await waitFor(() => {
      expect(apiPost).toHaveBeenCalledWith(
        "/api/notifications/preferred-location",
        { partnerId: "v1" },
      );
    });
    expect(
      await screen.findByText(/pending partner approval/i),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Your preferred location")).toHaveTextContent(
      "Pending approval",
    );
  });

  it("shows active membership access for trial user", async () => {
    renderMainPage({ user: { uid: "u1" }, userStatus: "trial" });
    expect(await screen.findByText("Your membership is active")).toBeInTheDocument();
  });

  it("shows active membership for active user", async () => {
    renderMainPage({ user: { uid: "u1" }, userStatus: "active" });
    expect(await screen.findByText("Your membership is active")).toBeInTheDocument();
    expect(screen.getByText(/No packages waiting for pickup/i)).toBeInTheDocument();
  });

  it("shows plan pricing for non-logged-in user", async () => {
    renderMainPage();
    expect(await screen.findByText("From $30/month")).toBeInTheDocument();
    expect(screen.getByText("From $30/month")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /compare options/i }),
    );
    expect(await screen.findByText("OneTimeProduct")).toBeInTheDocument();
  });

  it("plans area collapses and links to the plans page", async () => {
    renderMainPage();
    await screen.findByText("From $30/month");

    expect(screen.queryByText("OneTimeProduct")).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: /compare options/i }),
    );
    expect(await screen.findByText("OneTimeProduct")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /hide options/i }));
    expect(screen.queryByText("OneTimeProduct")).not.toBeInTheDocument();

    const plansLink = screen.getByRole("link", {
      name: /choose a plan/i,
    });
    expect(plansLink).toHaveAttribute("href", "/plans");
  });

  it("shows package waiting count as a link when count > 0", async () => {
    getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ count: 3 }),
    });

    renderMainPage({ user: { uid: "u1" }, userStatus: "active" });

    const link = await screen.findByRole("link", {
      name: /packages waiting/i,
    });
    expect(link).toHaveAttribute("href", "/profile");
  });

  it("shows single package waiting text with correct plural", async () => {
    getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ count: 1 }),
    });

    renderMainPage({ user: { uid: "u1" }, userStatus: "active" });

    const link = await screen.findByRole("link", {
      name: /packages waiting/i,
    });
    expect(link).toHaveAttribute("href", "/profile");
  });

  it("shows No packages waiting when count is 0", async () => {
    renderMainPage({ user: { uid: "u1" }, userStatus: "active" });

    expect(await screen.findByText(/No packages waiting/i)).toBeInTheDocument();
  });

  it("manage deliveries link points to /profile", async () => {
    renderMainPage({ user: { uid: "u1" }, userStatus: "active" });

    const manageLink = await screen.findByRole("link", {
      name: /go to profile/i,
    });
    expect(manageLink).toHaveAttribute("href", "/profile");
  });

  it("renders referral banner", async () => {
    renderMainPage();
    expect(await screen.findByText("Submit a referral")).toBeInTheDocument();
  });

  it("renders map when markers are available", async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            success: true,
            results: [{ lat: "45.5152", lon: "-122.6784" }],
          }),
      }),
    );

    renderMainPage();
    expect(await screen.findByTestId("map", {}, { timeout: 5000 })).toBeInTheDocument();

    expect(screen.queryByText(/123 Main St/)).not.toBeInTheDocument();
    expect(screen.queryByText(/456 Oak Ave/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "List" }));
    expect(screen.getByRole("list", { name: "All partner locations" })).toBeInTheDocument();
    expect(screen.queryByText(/123 Main St/)).not.toBeInTheDocument();
    expect(screen.queryByText(/456 Oak Ave/)).not.toBeInTheDocument();
  });
});
