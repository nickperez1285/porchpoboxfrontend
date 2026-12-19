import React from "react";
import { render, screen } from "@testing-library/react";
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
});
