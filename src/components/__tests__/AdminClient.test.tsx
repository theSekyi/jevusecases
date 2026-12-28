import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AdminClient } from "@/components/admin/AdminClient";

const FIRST = "first@example.com";
const SECOND = "second@example.com";
const adminResponse = (email: string) => new Response(JSON.stringify({
  admin: { email },
  summary: { views: 0, visitors: 0, returning: 0, rows: [] },
  sources: { visitors: 0, rows: [], partialSince: null, collecting: true },
  clicks: { clicks: 0, clickers: 0, tooFew: false, kinds: [], projects: [], hosts: [] },
}));
const refused = () => new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
const serverSays = (response: () => Response) => vi.stubGlobal("fetch", async () => response());

/** Another admin window, as far as this page can tell. */
let otherWindow: BroadcastChannel;
beforeEach(() => { otherWindow = new BroadcastChannel("jevusecases-admin-session"); });
afterEach(() => {
  otherWindow.close();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The tab goes to the background, or comes back. */
function setHidden(hidden: boolean) {
  vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
  act(() => { document.dispatchEvent(new Event("visibilitychange")); });
}
const focusWindow = () => act(async () => { window.dispatchEvent(new Event("focus")); });

async function openAsFirstAdmin() {
  serverSays(() => adminResponse(FIRST));
  render(<AdminClient section="dashboard" />);
  await screen.findByText(FIRST);
}

test("shows nothing about an account until the server confirms who is signed in", async () => {
  serverSays(() => adminResponse(FIRST));
  render(<AdminClient section="dashboard" />);

  expect(screen.getByRole("status")).toHaveTextContent("Loading…");
  expect(await screen.findByText(FIRST)).toBeInTheDocument();
});

test("a refused request offers a new sign-in and no data", async () => {
  serverSays(refused);
  render(<AdminClient section="traffic" />);

  expect(await screen.findByRole("alert")).toHaveTextContent("can no longer confirm who is signed in");
  expect(screen.getByRole("link", { name: "sign in again" })).toHaveAttribute("href", "/cdn-cgi/access/logout");
});

test("nothing stays on screen while the tab is hidden, and the same admin finds it again on return", async () => {
  await openAsFirstAdmin();

  setHidden(true);
  expect(screen.queryByText(FIRST)).not.toBeInTheDocument();

  setHidden(false);
  expect(await screen.findByText(FIRST)).toBeInTheDocument();
});

test("a different admin on return is not shown inside the first one's page", async () => {
  await openAsFirstAdmin();

  serverSays(() => adminResponse(SECOND));
  await focusWindow();

  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(screen.queryByText(FIRST)).not.toBeInTheDocument();
  expect(screen.queryByText(SECOND)).not.toBeInTheDocument();
});

test("a different admin found by one window is reported to the others", async () => {
  await openAsFirstAdmin();
  const heard = new Promise((resolve) => { otherWindow.onmessage = (event) => resolve(event.data); });

  serverSays(() => adminResponse(SECOND));
  await focusWindow();

  expect(await heard).toEqual({ email: SECOND });
});

test("signing out in one window empties another that is still in view", async () => {
  serverSays(() => adminResponse(FIRST));
  const left = render(<AdminClient section="dashboard" />, { container: document.body.appendChild(document.createElement("div")) });
  const right = render(<AdminClient section="traffic" />, { container: document.body.appendChild(document.createElement("div")) });
  await within(left.container).findByText(FIRST);
  await within(right.container).findByText(FIRST);

  const signOut = within(right.container).getByRole("link", { name: "Sign out" });
  signOut.addEventListener("click", (event) => event.preventDefault());
  fireEvent.click(signOut);

  expect(await within(left.container).findByRole("alert")).toBeInTheDocument();
  expect(within(left.container).queryByText(FIRST)).not.toBeInTheDocument();
});

test("a session refused in one window empties the others", async () => {
  await openAsFirstAdmin();
  const heard = new Promise((resolve) => { otherWindow.onmessage = (event) => resolve(event.data); });

  serverSays(refused);
  await focusWindow();

  expect(await heard).toEqual({ ended: true });
});

test("after a sign-out elsewhere, nothing brings the data back: not returning, not Back, not another window", async () => {
  await openAsFirstAdmin();
  otherWindow.postMessage({ ended: true });
  await screen.findByRole("alert");

  // The server has not finished signing out yet, so it would still answer with the old account.
  setHidden(true);
  setHidden(false);
  await focusWindow();
  await act(async () => {
    window.dispatchEvent(new Event("pagehide"));
    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
  });
  otherWindow.postMessage({ email: FIRST });
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

  expect(screen.queryByText(FIRST)).not.toBeInTheDocument();
  expect(screen.getByRole("alert")).toBeInTheDocument();
});

test("another window signing in as someone else ends the page of the first admin", async () => {
  await openAsFirstAdmin();

  otherWindow.postMessage({ email: SECOND });

  await waitFor(() => expect(screen.queryByText(FIRST)).not.toBeInTheDocument());
  expect(screen.getByRole("alert")).toBeInTheDocument();
});

test("an answer about the previous account, still on its way when another window switches, is not shown", async () => {
  let respond: (response: Response) => void = () => {};
  vi.stubGlobal("fetch", () => new Promise<Response>((resolve) => { respond = resolve; }));
  render(<AdminClient section="dashboard" />);
  otherWindow.postMessage({ email: SECOND });
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

  await act(async () => respond(adminResponse(FIRST)));

  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(screen.queryByText(FIRST)).not.toBeInTheDocument();
});

test("an answer that arrives after the tab went away is dropped", async () => {
  let respond: (response: Response) => void = () => {};
  vi.stubGlobal("fetch", () => new Promise<Response>((resolve) => { respond = resolve; }));
  render(<AdminClient section="dashboard" />);
  setHidden(true);

  await act(async () => respond(adminResponse(FIRST)));

  expect(screen.queryByText(FIRST)).not.toBeInTheDocument();
});

test("a session that ends while the page is in view is noticed within a minute", async () => {
  vi.useFakeTimers();
  serverSays(() => adminResponse(FIRST));
  render(<AdminClient section="dashboard" />);
  await act(() => vi.advanceTimersByTimeAsync(1));
  expect(screen.getByText(FIRST)).toBeInTheDocument();

  serverSays(refused);
  await act(() => vi.advanceTimersByTimeAsync(60_000));

  expect(screen.queryByText(FIRST)).not.toBeInTheDocument();
  expect(screen.getByRole("alert")).toBeInTheDocument();
});

test("when a check on the session gets no answer, what was on screen goes after ten seconds", async () => {
  vi.useFakeTimers();
  serverSays(() => adminResponse(FIRST));
  render(<AdminClient section="dashboard" />);
  await act(() => vi.advanceTimersByTimeAsync(1));

  vi.stubGlobal("fetch", () => new Promise<Response>(() => {}));
  await act(() => vi.advanceTimersByTimeAsync(70_000));

  expect(screen.queryByText(FIRST)).not.toBeInTheDocument();
  expect(screen.getByRole("alert")).toBeInTheDocument();
});
