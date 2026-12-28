"use client";
import { useEffect, useState } from "react";
import { TrafficDashboard } from "./TrafficDashboard";
import type { TrafficSummary } from "@/lib/trafficSummary";
import type { SourcesSummary } from "@/lib/sourceSummary";
import type { LinkClickSummary } from "@/lib/clickSummary";

interface AdminData {
  admin: { email: string };
  summary: TrafficSummary;
  sources: SourcesSummary;
  clicks: LinkClickSummary;
}

const SESSION_CHANNEL = "jevusecases-admin-session";
/** What open admin pages tell each other: someone signed out, or this is who the server says is signed in. */
type SessionMessage = { signedOut: true } | { email: string };
const REFRESH_MS = 60_000;
/** How long an answer may take before what is on screen counts as unconfirmed and is removed. */
const ANSWER_MS = 10_000;

/** Tells every other open admin page to drop what it shows. */
function announceSignOut() {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(SESSION_CHANNEL);
  channel.postMessage({ signedOut: true } satisfies SessionMessage);
  channel.close();
}

export function AdminClient({ section }: { section: "dashboard" | "traffic" | "account" }) {
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let controller = new AbortController();
    let shownEmail: string | null = null;
    // After a sign-out, asking again could overtake the sign-out itself and bring the data back. So this page stays
    // empty until it is opened again, or another window reports who is signed in now.
    let signedOut = false;
    const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(SESSION_CHANNEL);
    function clear() {
      controller.abort();
      shownEmail = null;
      setData(null);
      setError(false);
    }
    /** Asks who is signed in and what they may see. An answer to an earlier question is dropped. */
    function refresh() {
      controller.abort();
      const current = (controller = new AbortController());
      const deadline = setTimeout(() => {
        if (current.signal.aborted) return;
        clear();
        setError(true);
      }, ANSWER_MS);
      current.signal.addEventListener("abort", () => clearTimeout(deadline));
      fetch("/api/admin", { signal: current.signal, cache: "no-store" }).then(async response => {
        if (!response.ok) throw new Error("Admin access unavailable");
        const answer = await response.json();
        if (current.signal.aborted) return;
        shownEmail = answer.admin.email;
        setData(answer);
        setError(false);
        channel?.postMessage({ email: answer.admin.email } satisfies SessionMessage);
      }).catch(() => {
        if (current.signal.aborted) return;
        clear();
        setError(true);
      }).finally(() => clearTimeout(deadline));
    }
    // Someone may have signed out, or switched account, in another tab or window. So nothing stays on screen while
    // this page is hidden, and coming back to it starts from empty.
    const reload = () => { if (!signedOut) { clear(); refresh(); } };
    const onVisibility = () => { if (!document.hidden) reload(); else if (!signedOut) clear(); };
    const onPageShow = (event: PageTransitionEvent) => { if (event.persisted) reload(); };
    // A window left in view gets no such event. The others tell it about a sign-out or a new account, and it finds
    // an expired session by asking.
    channel?.addEventListener("message", ({ data: message }: MessageEvent<SessionMessage>) => {
      if ("signedOut" in message) {
        signedOut = true;
        clear();
        setError(true);
      } else if (!document.hidden && message.email !== shownEmail) {
        // Also while still waiting for an answer: that answer may be about the account before this one.
        signedOut = false;
        reload();
      }
    });
    const timer = setInterval(() => { if (!document.hidden && !signedOut) refresh(); }, REFRESH_MS);
    refresh();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", reload);
    window.addEventListener("pagehide", clear);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      controller.abort();
      channel?.close();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", reload);
      window.removeEventListener("pagehide", clear);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);
  return <main className="flex flex-1 justify-center bg-bp-bg px-6 py-16 font-bp-sans text-bp-ink">
    <div className="flex w-full max-w-6xl flex-col gap-8">
      <span className="font-bp-mono text-xs text-bp-accent">ADMIN</span>
      <h1 className="text-3xl font-bold">{section === "dashboard" ? "Dashboard" : section === "traffic" ? "Traffic" : "Account"}</h1>
      <nav aria-label="Admin sections" className="flex gap-5 text-sm underline">
        <a href="/admin">Dashboard</a><a href="/admin/traffic">Traffic</a><a href="/admin/account">Account</a>
        <a href="/cdn-cgi/access/logout" onClick={announceSignOut}>Sign out</a>
      </nav>
      {error ? <p role="alert">Admin access is unavailable. <a className="underline" href="/cdn-cgi/access/logout" onClick={announceSignOut}>Sign in again</a>.</p>
        : !data ? <p role="status">Loading…</p> : <>
          <p className="font-bp-mono text-sm">{data.admin.email}</p>
          {section === "traffic" ? <TrafficDashboard summary={data.summary} sources={data.sources} clicks={data.clicks} />
            : section === "account" ? <p>You sign in with an email code. No website password is required.</p>
              : <p>Review visits, sources, and link clicks under Traffic.</p>}
        </>}
    </div>
  </main>;
}
