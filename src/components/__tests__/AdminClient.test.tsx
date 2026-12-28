import { afterEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { AdminClient } from "@/components/admin/AdminClient";

afterEach(() => vi.unstubAllGlobals());

const answer = (status: number, body: unknown) => vi.stubGlobal("fetch", async () => new Response(JSON.stringify(body), { status }));

test("shows nothing about an account until the server confirms who is signed in", async () => {
  answer(200, { admin: { email: "owner@example.com" } });
  render(<AdminClient section="dashboard" />);

  expect(screen.getByRole("status")).toHaveTextContent("Loading…");
  expect(await screen.findByText("owner@example.com")).toBeInTheDocument();
});

test("a refused request offers a new sign-in and no data", async () => {
  answer(401, { error: "unauthorized" });
  render(<AdminClient section="traffic" />);

  expect(await screen.findByRole("alert")).toHaveTextContent("Admin access is unavailable.");
  expect(screen.getByRole("link", { name: "Sign in again" })).toHaveAttribute("href", "/cdn-cgi/access/logout");
});
