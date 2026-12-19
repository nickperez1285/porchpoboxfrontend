import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import PrefLocationModal from "./PrefLocationModal";
import {
  collection,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { apiPost } from "../utils/apiClient";

jest.mock("../firebase", () => ({ db: "mock-db" }));
jest.mock("firebase/firestore", () => ({
  collection: jest.fn(),
  getDocs: jest.fn(),
  query: jest.fn(),
  where: jest.fn(),
}));
jest.mock("../utils/apiClient", () => ({ apiPost: jest.fn() }));
jest.mock("./ApproximatePartnerMap", () => ({
  locations,
  selectedId,
}) => (
  <div data-testid="approximate-partner-map">
    {locations.map((location) => location.id).join(",")}
    {selectedId}
  </div>
));

const partner1 = {
  id: "p1",
  businessName: "Main Street Shop",
  streetAddress: "123 Main St",
  city: "Portland",
  state: "OR",
  storeHours: "9-5 M-F",
};

const partner2 = {
  id: "p2",
  businessName: "Oak Ave Post",
  streetAddress: "456 Oak Ave",
  city: "Beaverton",
  state: "OR",
};

const mockPartners = [partner1, partner2];

const defaultUser = { uid: "u1", email: "test@test.com" };

const renderModal = (overrides = {}) => {
  collection.mockImplementation((...segments) =>
    segments.map((s) => (typeof s === "string" ? s : "mock-db")).join("/"),
  );
  query.mockImplementation((...args) => args);
  where.mockImplementation(() => "where-clause");
  getDocs.mockResolvedValue({
    docs: mockPartners.map((p) => ({ id: p.id, data: () => p })),
  });

  return render(
    <PrefLocationModal
      user={overrides.user ?? defaultUser}
      onDone={overrides.onDone ?? jest.fn()}
      required={overrides.required ?? false}
    />,
  );
};

describe("PrefLocationModal", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn((url) => {
      const isPortland = String(url).includes("Portland");
      return Promise.resolve({
        ok: true,
        json: async () => ({
          results: [
            {
              lat: isPortland ? "45.5152" : "45.4871",
              lon: isPortland ? "-122.6784" : "-122.8037",
            },
          ],
        }),
      });
    });
    apiPost.mockResolvedValue({
      ok: true,
      json: async () => ({ success: true }),
    });
  });

  it("renders the modal with title and description", async () => {
    renderModal();
    expect(
      await screen.findByText("Choose Your Preferred Location"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Choose where you'd like your packages delivered/),
    ).toBeInTheDocument();
  });

  it("shows required description when required prop is true", async () => {
    renderModal({ required: true });
    expect(
      await screen.findByText(/Please select a partner location before subscribing/),
    ).toBeInTheDocument();
  });

  it("shows skip button when not required", async () => {
    renderModal({ required: false });
    expect(
      await screen.findByText("Skip for now"),
    ).toBeInTheDocument();
  });

  it("does not show skip button when required", () => {
    renderModal({ required: true });
    expect(
      screen.queryByText("Skip for now"),
    ).not.toBeInTheDocument();
  });

  it("renders partner list", async () => {
    renderModal();
    expect(
      await screen.findByText("Main Street Shop"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Oak Ave Post"),
    ).toBeInTheDocument();
  });

  it("shows only partner cities and states in the selection list", async () => {
    renderModal();
    expect(
      await screen.findByText("Portland, OR"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Beaverton, OR"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/123 Main St/)).not.toBeInTheDocument();
    expect(screen.queryByText(/456 Oak Ave/)).not.toBeInTheDocument();
  });

  it("shows hours for partner that has them", async () => {
    renderModal();
    expect(
      await screen.findByText("9-5 M-F"),
    ).toBeInTheDocument();
  });

  it("shows a city-level map without geocoding street addresses", async () => {
    renderModal();

    expect(
      await screen.findByTestId("approximate-partner-map"),
    ).toBeInTheDocument();
    expect(global.fetch).toHaveBeenCalled();
    global.fetch.mock.calls.forEach(([url]) => {
      expect(decodeURIComponent(url)).not.toContain("Main St");
      expect(decodeURIComponent(url)).not.toContain("Oak Ave");
    });
    expect(
      screen.getByText(
        "Map shows approximate city areas, not partner addresses.",
      ),
    ).toBeInTheDocument();
  });

  it("shows loading state when partners not yet loaded", () => {
    getDocs.mockImplementation(() => new Promise(() => {}));
    renderModal();
    expect(screen.getByText("Loading locations...")).toBeInTheDocument();
  });

  it("disables Save button when no partner selected", async () => {
    renderModal();
    const saveBtn = await screen.findByText("Save");
    expect(saveBtn).toBeDisabled();
  });

  it("enables Save button after selecting a partner", async () => {
    renderModal();
    await screen.findByText("Main Street Shop");

    fireEvent.click(screen.getByText("Main Street Shop"));
    const saveBtn = screen.getByText("Save");
    expect(saveBtn).not.toBeDisabled();
  });

  it("saves the selected preferred location through the API", async () => {
    const onDone = jest.fn();
    renderModal({ onDone });
    await screen.findByText("Main Street Shop");

    fireEvent.click(screen.getByText("Main Street Shop"));
    fireEvent.click(screen.getByText("Save"));

    await waitFor(() => {
      expect(apiPost).toHaveBeenCalledWith(
        "/api/notifications/preferred-location",
        { partnerId: "p1" },
      );
    });

    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });

  it("shows a clear error when the backend blocks a location change", async () => {
    apiPost.mockResolvedValue({
      ok: false,
      json: async () => ({
        message: "Your preferred location is locked after your first package check-in.",
      }),
    });
    const onDone = jest.fn();
    renderModal({ onDone });

    fireEvent.click(await screen.findByText("Main Street Shop"));
    fireEvent.click(screen.getByText("Save"));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Your preferred location is locked after your first package check-in.",
    );
    expect(onDone).not.toHaveBeenCalled();
  });

  it("calls onDone when Skip is clicked", async () => {
    const onDone = jest.fn();
    renderModal({ onDone, required: false });
    fireEvent.click(await screen.findByText("Skip for now"));
    expect(onDone).toHaveBeenCalled();
  });

  it("does not call updateDoc when nothing selected and Save is disabled", async () => {
    renderModal();
    await screen.findByText("Save");
    expect(apiPost).not.toHaveBeenCalled();
  });

  it("shows Saving... while saving", async () => {
    apiPost.mockImplementation(() => new Promise(() => {}));
    renderModal();
    await screen.findByText("Main Street Shop");

    fireEvent.click(screen.getByText("Main Street Shop"));
    fireEvent.click(screen.getByText("Save"));

    expect(await screen.findByText("Saving...")).toBeInTheDocument();
  });
});
