import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import StoreHoursScrollPicker, {
  DEFAULT_STORE_HOURS,
} from "./StoreHoursScrollPicker";

const originalScrollTo = HTMLElement.prototype.scrollTo;

describe("StoreHoursScrollPicker", () => {
  beforeEach(() => {
    HTMLElement.prototype.scrollTo = jest.fn();
  });

  afterEach(() => {
    if (originalScrollTo) {
      HTMLElement.prototype.scrollTo = originalScrollTo;
    } else {
      delete HTMLElement.prototype.scrollTo;
    }
  });

  it("allows selecting work days and splitting hours into two windows", () => {
    const onChange = jest.fn();
    render(
      <StoreHoursScrollPicker
        value={DEFAULT_STORE_HOURS}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByLabelText("Saturday"));
    expect(onChange).toHaveBeenLastCalledWith(
      "Mon-Sat | 9:00 AM – 5:00 PM",
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Split into two time windows" }),
    );

    expect(onChange).toHaveBeenLastCalledWith(
      "Mon-Sat | 9:00 AM – 12:30 PM; 1:30 PM – 5:00 PM",
    );
    expect(screen.getByRole("group", { name: "Second time window" })).toBeInTheDocument();
  });

  it("shows one row in each time dial", () => {
    render(
      <StoreHoursScrollPicker
        value={DEFAULT_STORE_HOURS}
        onChange={jest.fn()}
      />,
    );

    expect(
      screen.getAllByLabelText(/opening hour|opening minute|opening AM or PM|closing hour|closing minute|closing AM or PM/),
    ).toHaveLength(6);
    expect(
      document.querySelectorAll(".reg-scroll-column"),
    ).toHaveLength(6);
    document.querySelectorAll(".reg-scroll-column").forEach((column) => {
      expect(column).toHaveStyle({ height: "40px" });
    });
  });

  it("loads saved work days and split time windows for editing", () => {
    render(
      <StoreHoursScrollPicker
        value="Mon-Fri | 9:00 AM – 12:00 PM; 1:00 PM – 5:00 PM"
        onChange={jest.fn()}
      />,
    );

    expect(screen.getByLabelText("Monday")).toBeChecked();
    expect(screen.getByLabelText("Saturday")).not.toBeChecked();
    expect(screen.getByText(
      "Mon-Fri | 9:00 AM – 12:00 PM; 1:00 PM – 5:00 PM",
    )).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove second time window" })).toBeInTheDocument();
  });
});
