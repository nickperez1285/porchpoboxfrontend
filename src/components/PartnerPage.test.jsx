import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PartnerPage from "./PartnerPage";

jest.mock("./Seo", () => () => null);

describe("PartnerPage", () => {
  it("renders the partner page and its collapsed sections", () => {
    render(
      <MemoryRouter>
        <PartnerPage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("heading", {
        name: "Turn Your Location Into Extra Income",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Frequently Asked Questions"),
    ).toBeInTheDocument();
  });

  it("adds a spread-the-word step after approval", () => {
    render(
      <MemoryRouter>
        <PartnerPage />
      </MemoryRouter>,
    );

    const spreadWordStep = screen.getByText("Spread the word").closest("li");

    expect(spreadWordStep.previousElementSibling).toHaveTextContent("Get approved");
    expect(spreadWordStep).toHaveTextContent(
      "Reach out to your neighbors and local community to let them know you are their official Porch P.O. Box partner.",
    );
  });

  it("expands an FAQ question and partner responsibilities", () => {
    render(
      <MemoryRouter>
        <PartnerPage />
      </MemoryRouter>,
    );

    const faqQuestion = screen.getByText("How much can I earn?");
    fireEvent.click(faqQuestion);
    expect(
      screen.getByText(
        /Your earnings depend on the number of active customers/i,
      ),
    ).toBeInTheDocument();

    const responsibilities = screen.getByText("Partnership Responsibilities");
    fireEvent.click(responsibilities);
    expect(
      screen.getByText(/Check in packages promptly/i),
    ).toBeInTheDocument();
  });

  it("shows partner earnings at the updated per-subscriber rate", () => {
    render(
      <MemoryRouter>
        <PartnerPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByText("HOW MUCH CAN YOU EARN?"));

    expect(
      screen.getByText(/\$20\/person\/month for every subscriber/i),
    ).toBeInTheDocument();
    expect(screen.getByText("$2,000")).toBeInTheDocument();
  });
});
