import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import SubmitPage from "../submit/page";

afterEach(() => vi.unstubAllGlobals());

test("an incomplete form takes the reader to the first field to correct", () => {
  render(<SubmitPage />);

  fireEvent.click(screen.getByRole("button", { name: /submit/i }));

  const first = screen.getAllByRole("textbox")[0];
  expect(first).toHaveFocus();
  expect(first).toHaveAccessibleDescription(/\w/);
});

test("a field the server refuses gets focus too", async () => {
  // Only the network is replaced: the browser's own checks pass, and the server disagrees about one field.
  vi.stubGlobal("fetch", async () => Response.json({ fieldErrors: { sourceLink: "This project is already listed." } }, { status: 400 }));
  render(<SubmitPage />);
  const link = document.getElementById("sourceLink")!;
  fireEvent.change(document.getElementById("name")!, { target: { value: "Receipt reader" } });
  fireEvent.change(document.getElementById("description")!, { target: { value: "Reads receipts and sorts them by type with Jev." } });
  fireEvent.change(document.getElementById("category")!, { target: { value: "security / guardrails" } });
  fireEvent.change(link, { target: { value: "https://github.com/ann/receipts" } });

  fireEvent.click(screen.getByRole("button", { name: /submit/i }));

  await waitFor(() => expect(link).toHaveFocus());
  expect(link).toHaveAccessibleDescription("This project is already listed.");
});
