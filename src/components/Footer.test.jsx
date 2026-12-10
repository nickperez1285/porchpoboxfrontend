import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Footer from "./Footer";

describe("Footer", () => {
  it("links the Facebook button to the public Porch P.O. Box page", () => {
    render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>,
    );

    const facebookLink = screen.getByRole("link", {
      name: "Porch P.O. Box on Facebook",
    });

    expect(facebookLink).toHaveAttribute(
      "href",
      "https://www.facebook.com/porchpobox",
    );
    expect(facebookLink).toHaveAttribute("target", "_blank");
  });

  it("links Help to the contact form", () => {
    render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: "Help" })).toHaveAttribute(
      "href",
      "/contact",
    );
  });

  it("links the partner application CTA to the apply page", () => {
    render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("link", { name: /Become a Partner/ }),
    ).toHaveAttribute("href", "/apply");
  });
});
