import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { onSnapshot } from "firebase/firestore";
import Partners from "./Partners";

jest.mock("../firebase", () => ({ db: {} }));
jest.mock("./CustomerList", () => () => null);
jest.mock("./PartnerCustomerApprovals", () => () => null);
jest.mock("firebase/firestore", () => ({
  collection: jest.fn((db, ...segments) => ({
    collectionName: segments[segments.length - 1],
  })),
  onSnapshot: jest.fn(),
  orderBy: jest.fn(),
  query: jest.fn((reference) => reference),
}));

describe("Partners dashboard", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("shows only the four most recent activity rows", () => {
    const activityDocs = Array.from({ length: 31 }, (_, index) => ({
      id: `event-${index}`,
      data: () => ({
        type: "check-in",
        timestamp: new Date(index * 1000),
        customerName: `Customer ${index + 1}`,
        packageCount: 1,
      }),
    }));

    let snapshotIndex = 0;
    onSnapshot.mockImplementation((_, onNext) => {
      onNext({ docs: snapshotIndex++ === 0 ? activityDocs : [] });
      return jest.fn();
    });

    render(
      <MemoryRouter>
        <Partners
          user={{ uid: "partner-user" }}
          partnerProfile={{
            id: "partner-1",
            approved: true,
            businessName: "Main Street",
            firstName: "Alex",
            lastName: "Rivera",
          }}
          authLoading={false}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("Customer 31")).toBeInTheDocument();
    expect(screen.getByText("Contact: Alex Rivera")).toBeInTheDocument();
    expect(screen.getByText("Customer 28")).toBeInTheDocument();
    expect(screen.queryByText("Customer 27")).not.toBeInTheDocument();
    expect(screen.getAllByText("Check In")).toHaveLength(4);
  });

  it("shows persistent instructions and walks through dashboard sections", () => {
    onSnapshot.mockImplementation((_, onNext) => {
      onNext({ docs: [] });
      return jest.fn();
    });

    render(
      <MemoryRouter>
        <Partners
          user={{ uid: "partner-user" }}
          partnerProfile={{ id: "partner-1", approved: true }}
          authLoading={false}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("General instructions")).toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Partner dashboard walkthrough" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Step 1 of 5")).toBeInTheDocument();
    expect(document.getElementById("partner-dashboard-overview")).toHaveClass(
      "partner-dashboard-tour__target",
    );

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Step 2 of 5")).toBeInTheDocument();
    expect(document.getElementById("partner-dashboard-actions")).toHaveClass(
      "partner-dashboard-tour__target",
    );
  });

  it("skips the walkthrough for the current session only", () => {
    onSnapshot.mockImplementation((_, onNext) => {
      onNext({ docs: [] });
      return jest.fn();
    });
    const { unmount } = render(
      <MemoryRouter>
        <Partners
          user={{ uid: "partner-user" }}
          partnerProfile={{ id: "partner-1", approved: true }}
          authLoading={false}
        />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Skip" }));
    unmount();
    render(
      <MemoryRouter>
        <Partners
          user={{ uid: "partner-user" }}
          partnerProfile={{ id: "partner-1", approved: true }}
          authLoading={false}
        />
      </MemoryRouter>,
    );

    expect(
      screen.queryByRole("dialog", { name: "Partner dashboard walkthrough" }),
    ).not.toBeInTheDocument();
  });

  it("removes general instructions permanently when checked", () => {
    onSnapshot.mockImplementation((_, onNext) => {
      onNext({ docs: [] });
      return jest.fn();
    });
    render(
      <MemoryRouter>
        <Partners
          user={{ uid: "partner-user" }}
          partnerProfile={{ id: "partner-1", approved: true }}
          authLoading={false}
        />
      </MemoryRouter>,
    );

    fireEvent.click(
      screen.getByRole("checkbox", { name: "Remove from dashboard" }),
    );
    expect(screen.queryByText("General instructions")).not.toBeInTheDocument();
    expect(
      window.localStorage.getItem(
        "porchpobox:partner-dashboard-instructions-removed:partner-1",
      ),
    ).toBe("true");
  });
});
