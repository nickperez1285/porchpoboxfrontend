import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import PartnerCustomerApprovals from "./PartnerCustomerApprovals";
import { apiGet, apiPost } from "../utils/apiClient";

jest.mock("../utils/apiClient", () => ({
  apiGet: jest.fn(),
  apiPost: jest.fn(),
}));

describe("PartnerCustomerApprovals", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    apiGet.mockResolvedValue({
      ok: true,
      json: async () => [
        {
          id: "customer-1",
          name: "Alice Rivera",
          email: "alice@example.com",
          status: "pending",
        },
        {
          id: "customer-2",
          name: "Bob Smith",
          email: "bob@example.com",
          phoneNumber: "555-0102",
          status: "accepted",
        },
      ],
    });
    apiPost.mockResolvedValue({
      ok: true,
      json: async () => ({ success: true }),
    });
  });

  it("shows pending and accepted customer statuses", async () => {
    render(<PartnerCustomerApprovals />);

    expect(await screen.findByText("Awaiting acceptance")).toBeInTheDocument();
    expect(screen.getByText("Current customer")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Accept" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reject" })).toBeInTheDocument();
    expect(screen.getByText("bob@example.com")).toBeInTheDocument();
    expect(screen.getByText("555-0102")).toBeInTheDocument();
  });

  it("accepts a pending customer", async () => {
    render(<PartnerCustomerApprovals />);
    fireEvent.click(await screen.findByRole("button", { name: "Accept" }));

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(
        "/api/notifications/partner-customers/customer-1/decision",
        { decision: "accept" },
      ),
    );
    await waitFor(() =>
      expect(screen.getAllByText("Current customer")).toHaveLength(2),
    );
    expect(screen.getByText("alice@example.com")).toBeInTheDocument();
  });

  it("rejects a pending customer from the list", async () => {
    render(<PartnerCustomerApprovals />);
    fireEvent.click(await screen.findByRole("button", { name: "Reject" }));

    await waitFor(() =>
      expect(apiPost).toHaveBeenCalledWith(
        "/api/notifications/partner-customers/customer-1/decision",
        { decision: "reject" },
      ),
    );
    await waitFor(() =>
      expect(screen.queryByText("Alice Rivera")).not.toBeInTheDocument(),
    );
  });
});
