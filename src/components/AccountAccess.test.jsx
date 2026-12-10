import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AccountAccess from "./AccountAccess";

jest.mock("./Login", () => () => null);
jest.mock("./Register", () => () => null);
jest.mock("./PartnerRegister", () => () => <p>Partner registration form</p>);

describe("AccountAccess", () => {
  it("renders partner registration at the partner signup URL", () => {
    render(
      <MemoryRouter
        initialEntries={["/account?mode=signup&role=partner"]}
      >
        <Routes>
          <Route path="/account" element={<AccountAccess />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Partner registration form")).toBeInTheDocument();
  });
});
