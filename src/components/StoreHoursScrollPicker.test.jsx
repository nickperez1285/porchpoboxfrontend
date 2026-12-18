import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import StoreHoursScrollPicker, {
  DEFAULT_STORE_HOURS,
} from "./StoreHoursScrollPicker";

describe("StoreHoursScrollPicker", () => {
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

  it("uses time inputs for opening and closing availability", () => {
    const onChange = jest.fn();
    render(
      <StoreHoursScrollPicker
        value={DEFAULT_STORE_HOURS}
        onChange={onChange}
      />,
    );

    const openingTime = screen.getByLabelText("First time window opening time");
    const closingTime = screen.getByLabelText("First time window closing time");
    expect(openingTime).toHaveAttribute("type", "time");
    expect(openingTime).toHaveValue("09:00");
    expect(openingTime).toHaveAttribute("step", "900");
    expect(closingTime).toHaveValue("17:00");
    expect(document.querySelector(".reg-scroll-column")).not.toBeInTheDocument();

    fireEvent.change(openingTime, { target: { value: "10:30" } });
    expect(onChange).toHaveBeenLastCalledWith(
      "Mon-Fri | 10:30 AM – 5:00 PM",
    );

    fireEvent.change(closingTime, { target: { value: "18:15" } });
    expect(onChange).toHaveBeenLastCalledWith(
      "Mon-Fri | 10:30 AM – 6:15 PM",
    );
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
