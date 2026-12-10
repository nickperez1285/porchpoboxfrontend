import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { apiPost } from "../utils/apiClient";
import AdminGroupEmail from "./AdminGroupEmail";

jest.mock("../utils/apiClient", () => ({
  apiPost: jest.fn(),
}));

describe("AdminGroupEmail", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    apiPost.mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({
        message: "Email sent to 1 partner(s)",
        failed: 0,
      }),
    });
  });

  it("sends selected attachments with the partner broadcast", async () => {
    render(<AdminGroupEmail />);

    fireEvent.change(
      screen.getByPlaceholderText(
        "e.g. Important update regarding package receiving",
      ),
      { target: { value: "Partner update" } },
    );
    fireEvent.change(
      screen.getByPlaceholderText("<p>Write your message here...</p>"),
      { target: { value: "<p>Important information</p>" } },
    );

    const attachment = new File(["hello"], "notice.txt", {
      type: "text/plain",
    });
    fireEvent.change(screen.getByLabelText("Email attachments"), {
      target: { files: [attachment] },
    });

    await screen.findByText("notice.txt (1 KB)");
    fireEvent.click(
      screen.getByRole("button", {
        name: "Send to All Approved Partners",
      }),
    );

    await waitFor(() => {
      expect(apiPost).toHaveBeenCalledWith(
        "/api/notifications/group-email",
        expect.objectContaining({
          subject: "Partner update",
          html: "<p>Important information</p>",
          attachments: [
            {
              filename: "notice.txt",
              content: "aGVsbG8=",
              content_type: "text/plain",
            },
          ],
        }),
      );
    });
    expect(await screen.findByText("Email sent to 1 partner(s)")).toBeInTheDocument();
  });
});
