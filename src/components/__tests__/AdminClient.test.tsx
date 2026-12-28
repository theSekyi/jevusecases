import { afterEach, expect, test, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AdminClient } from "@/components/admin/AdminClient";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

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

/** The tab goes to the background, or comes back. */
function setHidden(hidden: boolean) {
  vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
  act(() => { document.dispatchEvent(new Event("visibilitychange")); });
}

test("nothing of the first admin is left once the tab goes away, and coming back shows who is signed in now", async () => {
  answer(200, { admin: { email: "first@example.com" } });
  render(<AdminClient section="dashboard" />);
  await screen.findByText("first@example.com");

  setHidden(true);
  expect(screen.queryByText("first@example.com")).not.toBeInTheDocument();

  answer(200, { admin: { email: "second@example.com" } });
  setHidden(false);
  expect(await screen.findByText("second@example.com")).toBeInTheDocument();
  expect(screen.queryByText("first@example.com")).not.toBeInTheDocument();
});

test("signing out in another tab is noticed on return", async () => {
  answer(200, { admin: { email: "first@example.com" } });
  render(<AdminClient section="dashboard" />);
  await screen.findByText("first@example.com");

  setHidden(true);
  answer(401, { error: "unauthorized" });
  setHidden(false);

  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(screen.queryByText("first@example.com")).not.toBeInTheDocument();
});

test("a page restored by the Back button asks again instead of showing what it held", async () => {
  answer(200, { admin: { email: "first@example.com" } });
  render(<AdminClient section="dashboard" />);
  await screen.findByText("first@example.com");

  answer(401, { error: "unauthorized" });
  act(() => {
    window.dispatchEvent(new Event("pagehide"));
    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
  });

  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(screen.queryByText("first@example.com")).not.toBeInTheDocument();
});

test("an answer that arrives after the tab went away is dropped", async () => {
  let respond: (response: Response) => void = () => {};
  vi.stubGlobal("fetch", () => new Promise<Response>((resolve) => { respond = resolve; }));
  render(<AdminClient section="dashboard" />);
  setHidden(true);

  await act(async () => respond(new Response(JSON.stringify({ admin: { email: "late@example.com" } }))));

  expect(screen.queryByText("late@example.com")).not.toBeInTheDocument();
});

test("signing out in one window empties another that is still in view", async () => {
  answer(200, {
    admin: { email: "first@example.com" },
    summary: { views: 0, visitors: 0, returning: 0, rows: [] },
    sources: { visitors: 0, rows: [], partialSince: null, collecting: true },
    clicks: { clicks: 0, clickers: 0, tooFew: false, kinds: [], projects: [], hosts: [] },
  });
  const left = render(<AdminClient section="dashboard" />, { container: document.body.appendChild(document.createElement("div")) });
  const right = render(<AdminClient section="traffic" />, { container: document.body.appendChild(document.createElement("div")) });
  await within(left.container).findByText("first@example.com");
  await within(right.container).findByText("first@example.com");

  const signOut = within(right.container).getByRole("link", { name: "Sign out" });
  signOut.addEventListener("click", (event) => event.preventDefault());
  fireEvent.click(signOut);

  await waitFor(() => expect(within(left.container).queryByText("first@example.com")).not.toBeInTheDocument());
  expect(within(left.container).getByRole("alert")).toBeInTheDocument();
});

test("focusing a window that stayed in view shows who is signed in now", async () => {
  answer(200, { admin: { email: "first@example.com" } });
  render(<AdminClient section="dashboard" />);
  await screen.findByText("first@example.com");

  answer(200, { admin: { email: "second@example.com" } });
  act(() => { window.dispatchEvent(new Event("focus")); });

  expect(screen.queryByText("first@example.com")).not.toBeInTheDocument();
  expect(await screen.findByText("second@example.com")).toBeInTheDocument();
});

test("a session that ends while the page is in view is noticed within a minute", async () => {
  vi.useFakeTimers();
  try {
    answer(200, { admin: { email: "first@example.com" } });
    render(<AdminClient section="dashboard" />);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(screen.getByText("first@example.com")).toBeInTheDocument();

    answer(401, { error: "unauthorized" });
    await act(() => vi.advanceTimersByTimeAsync(60_000));

    expect(screen.queryByText("first@example.com")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});

test("when a check on the session gets no answer, what was on screen goes after ten seconds", async () => {
  vi.useFakeTimers();
  try {
    answer(200, { admin: { email: "first@example.com" } });
    render(<AdminClient section="dashboard" />);
    await act(() => vi.advanceTimersByTimeAsync(1));

    vi.stubGlobal("fetch", () => new Promise<Response>(() => {}));
    await act(() => vi.advanceTimersByTimeAsync(70_000));

    expect(screen.queryByText("first@example.com")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});

/** Another admin window, as far as this page can tell. */
function otherWindow(message: unknown) {
  const channel = new BroadcastChannel("jevusecases-admin-session");
  channel.postMessage(message);
  return channel;
}

test("another window signing in as someone else replaces the account shown here", async () => {
  answer(200, { admin: { email: "first@example.com" } });
  render(<AdminClient section="dashboard" />);
  await screen.findByText("first@example.com");

  answer(200, { admin: { email: "second@example.com" } });
  const channel = otherWindow({ email: "second@example.com" });

  expect(await screen.findByText("second@example.com")).toBeInTheDocument();
  expect(screen.queryByText("first@example.com")).not.toBeInTheDocument();
  channel.close();
});

test("after a sign-out elsewhere, the regular check does not bring the data back", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  try {
    answer(200, { admin: { email: "first@example.com" } });
    render(<AdminClient section="dashboard" />);
    await screen.findByText("first@example.com");
    const channel = otherWindow({ signedOut: true });
    await screen.findByRole("alert");

    // The server has not finished signing out yet, so it would still answer with the old account.
    await act(() => vi.advanceTimersByTimeAsync(180_000));

    expect(screen.queryByText("first@example.com")).not.toBeInTheDocument();
    channel.close();
  } finally {
    vi.useRealTimers();
  }
});

test("an answer about the previous account, still on its way when another window switches, is dropped", async () => {
  let respond: (response: Response) => void = () => {};
  vi.stubGlobal("fetch", () => new Promise<Response>((resolve) => { respond = resolve; }));
  render(<AdminClient section="dashboard" />);
  const answerFirst = respond;

  answer(200, { admin: { email: "second@example.com" } });
  const channel = otherWindow({ email: "second@example.com" });
  await screen.findByText("second@example.com");
  await act(async () => answerFirst(new Response(JSON.stringify({ admin: { email: "first@example.com" } }))));

  expect(screen.getByText("second@example.com")).toBeInTheDocument();
  expect(screen.queryByText("first@example.com")).not.toBeInTheDocument();
  channel.close();
});

test("after a sign-out elsewhere, returning to this window does not bring the data back", async () => {
  answer(200, { admin: { email: "first@example.com" } });
  render(<AdminClient section="dashboard" />);
  await screen.findByText("first@example.com");
  const channel = otherWindow({ signedOut: true });
  await screen.findByRole("alert");

  // The server has not finished signing out yet, so it would still answer with the old account.
  setHidden(true);
  setHidden(false);
  await act(async () => { window.dispatchEvent(new Event("focus")); });

  expect(screen.queryByText("first@example.com")).not.toBeInTheDocument();
  expect(screen.getByRole("alert")).toBeInTheDocument();
  channel.close();
});
