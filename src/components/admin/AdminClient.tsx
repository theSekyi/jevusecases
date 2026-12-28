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
/** What open admin pages tell each other: a session is over, or who the server just said is signed in. */
type SessionMessage = { ended: true } | { email: string };
const REFRESH_MS = 60_000;
/** How long an answer may take before what is on screen counts as unconfirmed and is removed. */
const ANSWER_MS = 10_000;

function openChannel(): BroadcastChannel | null {
  return typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(SESSION_CHANNEL);
}

/** Tells every other open admin page to drop what it shows. */
function announceSignOut() {
  const channel = openChannel();
  channel?.postMessage({ ended: true } satisfies SessionMessage);
  channel?.close();
}

/**
 * Shows one admin's data and never another's. Someone can sign out or switch account in a different window at any
 * moment, and requests can be answered out of order. So the first sign that the session changed ends this page:
 * it empties, stops asking, and stays that way until it is opened again.
 */
export function AdminClient({ section }: { section: "dashboard" | "traffic" | "account" }) {
  const [data, setData] = useState<AdminData | null>(null);
  const [ended, setEnded] = useState(false);
  useEffect(() => {
    const channel = openChannel();
    let controller = new AbortController();
    let email: string | null = null;
    let over = false;
    function end() {
      over = true;
      controller.abort();
      setData(null);
      setEnded(true);
    }
    function hide() {
      controller.abort();
      setData(null);
    }
    async function refresh() {
      if (over) return;
      controller.abort();
      const current = (controller = new AbortController());
      const deadline = setTimeout(() => { if (!current.signal.aborted) end(); }, ANSWER_MS);
      try {
        const response = await fetch("/api/admin", { signal: current.signal, cache: "no-store" });
        if (current.signal.aborted) return;
        if (response.status === 401) announceSignOut();
        if (!response.ok) return end();
        const answer: AdminData = await response.json();
        if (current.signal.aborted) return;
        if (email !== null && answer.admin.email !== email) {
          channel?.postMessage({ email: answer.admin.email } satisfies SessionMessage);
          return end();
        }
        email = answer.admin.email;
        setData(answer);
        channel?.postMessage({ email } satisfies SessionMessage);
      } catch {
        if (!current.signal.aborted) end();
      } finally {
        clearTimeout(deadline);
      }
    }
    // Nothing stays on screen while the page is hidden, and coming back to it starts from empty.
    const reload = () => { hide(); void refresh(); };
    const onVisibility = () => (document.hidden ? hide() : reload());
    const onPageShow = (event: PageTransitionEvent) => { if (event.persisted) reload(); };
    channel?.addEventListener("message", ({ data: message }: MessageEvent<SessionMessage>) => {
      if ("ended" in message) end();
      // Before the first answer there is no account to compare. That answer must then match this one.
      else if (email === null) email = message.email;
      else if (message.email !== email) end();
    });
    const timer = setInterval(() => { if (!document.hidden) void refresh(); }, REFRESH_MS);
    void refresh();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", reload);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      controller.abort();
      channel?.close();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", reload);
      window.removeEventListener("pagehide", hide);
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
      {ended ? <p role="alert">This page can no longer confirm who is signed in. <a className="underline" href="">Reload it</a>, or <a className="underline" href="/cdn-cgi/access/logout" onClick={announceSignOut}>sign in again</a>.</p>
        : !data ? <p role="status">Loading…</p> : <>
          <p className="font-bp-mono text-sm">{data.admin.email}</p>
          {section === "traffic" ? <TrafficDashboard summary={data.summary} sources={data.sources} clicks={data.clicks} />
            : section === "account" ? <p>You sign in with an email code. No website password is required.</p>
              : <p>Review visits, sources, and link clicks under Traffic.</p>}
        </>}
    </div>
  </main>;
}
