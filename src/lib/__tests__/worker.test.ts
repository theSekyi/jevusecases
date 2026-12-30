// @vitest-environment node
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import worker, { createWorker } from "../../worker";
import { projectPages } from "../projectPages";
import { getProjects } from "../projects";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { verifyAccessIdentity } from "../accessIdentity";
import { D1Store } from "../d1Store";
import projects from "../../data/worker-projects.json";
import { hashVisitor } from "../visitorHash";

const runtime = new Miniflare(convertV4MiniflareOptions({ modules: true, script: "export default {fetch(){return new Response('ok')}}",
  compatibilityDate: "2026-10-07", d1Databases: { DB: "jev-http-test" } }));
const DB = await runtime.getD1Database("DB");
const env = { DB, APP_ENV: "production", WRITE_MODE: "normal", SUBMISSIONS_ENABLED: "false", VISITOR_HASH_SECRET: "functional-test-secret-with-32-characters",
  ASSETS: { async fetch() { return new Response("<!doctype html><title>Static page</title>", { headers: { "Content-Type": "text/html" } }); } } };
const headers = { "cf-connecting-ip": "192.0.2.10", "user-agent": "Mozilla/5.0", "sec-fetch-site": "same-origin" };
async function call(path: string, init: RequestInit = {}, overrides = {}) {
  const pending: Promise<unknown>[] = [];
  const response = await worker.fetch(new Request(`https://www.jevusecases.com${path}`, { ...init, headers: { ...headers, ...init.headers } }),
    { ...env, ...overrides }, { waitUntil(promise) { pending.push(promise); } });
  await Promise.all(pending);
  return response;
}
beforeAll(async () => {
  const statements = readFileSync("migrations/0001_initial.sql", "utf8").split(";").map(part => part.trim()).filter(Boolean);
  await DB.batch(statements.map(statement => DB.prepare(statement)));
});
beforeEach(async () => { await DB.batch([DB.prepare("DELETE FROM visitor_events"), DB.prepare("DELETE FROM link_clicks"),
  DB.prepare("DELETE FROM admin_sessions"), DB.prepare("DELETE FROM admin_users")]); });
afterEach(() => { vi.unstubAllGlobals(); });
afterAll(() => runtime.dispose());

test("a public navigation stores the stable hash and only the referring host", async () => {
  expect((await call("/?ref=launch", { headers: { referer: "https://example.com/private?token=secret" } })).status).toBe(200);
  expect((await DB.prepare("SELECT visitor_hash,ref,referrer_host,path FROM visitor_events").all()).results).toEqual([
    { visitor_hash: hashVisitor("192.0.2.10", env.VISITOR_HASH_SECRET), ref: "launch", referrer_host: "example.com", path: "/" },
  ]);
});
test.each([
  [{ headers: { "purpose": "prefetch" } }, {}],
  [{ headers: { "next-router-prefetch": "1" } }, {}],
  [{ headers: { "sec-purpose": "prefetch;prerender" } }, {}],
  [{ headers: { "user-agent": "Googlebot" } }, {}],
  [{ headers: { "cookie": "CF_Authorization=opaque" } }, {}],
  [{ headers: { "cookie": "jevusecases_session=opaque" } }, {}],
  [{}, { APP_ENV: "preview" }],
  [{}, { WRITE_MODE: "maintenance" }],
  [{ method: "HEAD" }, {}],
])("excluded public requests leave analytics empty (%j)", async (init, overrides) => {
  await call("/", init, overrides);
  expect((await DB.prepare("SELECT count(*) AS count FROM visitor_events").all()).results).toEqual([{ count: 0 }]);
});
test("click HTTP boundary validates input and derives destination from catalogue", async () => {
  const project = projects.find(project => project.github)!;
  const init = { method: "POST", body: JSON.stringify({ kind: "source", project: project.id }), headers: { referer: "https://www.jevusecases.com/" } };
  expect((await call("/api/link-click", init)).status).toBe(204);
  expect((await call("/api/link-click", init)).status).toBe(204);
  expect((await DB.prepare("SELECT kind,project_id,host,path,visitor_hash FROM link_clicks").all()).results).toEqual([
    { kind: "source", project_id: project.id, host: "github.com", path: "/", visitor_hash: hashVisitor("192.0.2.10", env.VISITOR_HASH_SECRET) },
  ]);
  expect((await call("/api/link-click", { method: "POST", body: JSON.stringify({ kind: "source", project: project.id, host: "evil.example" }) })).status).toBe(400);
  expect((await call("/api/link-click", { method: "POST", body: "x".repeat(513) })).status).toBe(413);
});
test.each(["/admin", "/admin.html", "/admin/traffic", "/api/admin"])("missing or forged identity cannot retrieve %s", async path => {
  const response = await call(path, { headers: { "cf-access-jwt-assertion": "forged", "cf-access-authenticated-user-email": "owner@example.com" } });
  expect(response.status).toBe(401);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(await response.json()).toEqual({ error: "unauthorized" });
});
test("maintenance disables click and submission writes", async () => {
  expect((await call("/api/link-click", { method: "POST", body: JSON.stringify({ kind: "footer_repo" }) }, { WRITE_MODE: "maintenance" })).status).toBe(503);
  expect((await call("/api/submit", { method: "POST", body: "{}" }, { WRITE_MODE: "maintenance", SUBMISSIONS_ENABLED: "true" })).status).toBe(503);
  expect((await call("/api/submit", { method: "POST", body: "{}" }, { SUBMISSIONS_ENABLED: "false" })).status).toBe(503);
  expect((await DB.prepare("SELECT count(*) AS count FROM link_clicks").all()).results).toEqual([{ count: 0 }]);
});
test("canonical redirect preserves the path and query", async () => {
  const response = await worker.fetch(new Request("https://jevusecases.com/privacy?ref=launch"), env, { waitUntil() {} });
  expect(response.status).toBe(308);
  expect(response.headers.get("location")).toBe("https://www.jevusecases.com/privacy?ref=launch");
});
test("a signed identity needs the D1 allowlist, and revocation immediately denies it", async () => {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const resolver = createLocalJWKSet({ keys: [{ ...await exportJWK(publicKey), kid: "provider-key", alg: "RS256" }] });
  const app = createWorker((token, config) => verifyAccessIdentity(token, config, resolver));
  const config = { ...env, ACCESS_ISSUER: "https://fixture.cloudflareaccess.com", ACCESS_AUD: "fixture-app" };
  const token = await new SignJWT({ email: "owner@example.com" }).setProtectedHeader({ alg: "RS256", kid: "provider-key" })
    .setIssuer(config.ACCESS_ISSUER).setAudience(config.ACCESS_AUD).setSubject("owner").setIssuedAt().setExpirationTime("1h").sign(privateKey);
  const get = (path: string) => app.fetch(new Request(`https://www.jevusecases.com${path}`, { headers: { "cf-access-jwt-assertion": token } }), config, { waitUntil() {} });
  expect((await get("/api/admin")).status).toBe(401);
  const store = new D1Store(DB);
  await store.inviteAdmin("owner@example.com");
  const now = new Date();
  const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) * 1000;
  const visit = { country: "GH", path: "/", visitorHash: "first", ref: null, referrerHost: "(direct)" };
  await store.recordVisit(visit, midnight - 4_000_000);
  await store.recordVisit(visit, midnight + 4_000_000);
  await store.recordVisit({ ...visit, country: "US", visitorHash: "second" }, midnight + 4_000_000);
  const response = await get("/api/admin");
  expect(response.status).toBe(200);
  const data = await response.json();
  expect(data.admin.email).toBe("owner@example.com");
  expect(data.summary).toEqual({ visitors: 2, returning: 1, views: 3, rows: [{ kind: "other", views: 3, visitors: 2 }] });
  const login = await get("/admin/login");
  expect(login.status).toBe(302);
  expect(login.headers.get("location")).toBe("/admin");
  await store.revokeAdmin("owner@example.com");
  expect((await get("/api/admin")).status).toBe(401);
});

const rows = async (query: string) => (await DB.prepare(query).all()).results;
const click = (body: unknown, extra: Record<string, string> = {}, overrides = {}) =>
  call("/api/link-click", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: extra }, overrides);

test("a visit from inside the site is internal, and a repeat within seconds is one visit", async () => {
  await call("/submit", { headers: { referer: "https://www.jevusecases.com/" } });
  await call("/submit", { headers: { referer: "https://www.jevusecases.com/" } });
  expect(await rows("SELECT path,referrer_host FROM visitor_events")).toEqual([{ path: "/submit", referrer_host: "(internal)" }]);
});
test("a known project page is a visit, and a page that does not exist is not", async () => {
  await call("/p/jevnql-0c3246ad");
  await call("/p/no-such-project", { headers: { "cf-connecting-ip": "192.0.2.11" } });
  await call("/made/up", { headers: { "cf-connecting-ip": "192.0.2.12" } });
  expect(await rows("SELECT path FROM visitor_events")).toEqual([{ path: "/p/jevnql-0c3246ad" }]);
});
test("reading the benchmark counts once and downloading its evidence adds no page visits", async () => {
  await call("/benchmarks/command-failures");
  await call("/benchmarks/command-failures.json");
  await call("/benchmarks/replay.py");
  expect(await rows("SELECT path FROM visitor_events")).toEqual([{ path: "/benchmarks/command-failures" }]);
});
test("a page still loads when recording the visit fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const broken = { prepare() { throw new Error("D1 unavailable"); }, batch() { throw new Error("D1 unavailable"); } };
  expect((await call("/privacy", {}, { DB: broken })).status).toBe(200);
});
test.each([
  ["https://www.jevusecases.com/submit?x=1", "/submit"],
  ["https://www.jevusecases.com/privacy#top", "/privacy"],
  ["https://www.jevusecases.com/p/jevnql-0c3246ad?ref=x-share", "/p/jevnql-0c3246ad"],
  ["https://evil.example/", null],
  ["not a url", null],
])("a click from %s stores the page as %s", async (referer, path) => {
  expect((await click({ kind: "submit" }, { referer })).status).toBe(204);
  expect(await rows("SELECT kind,project_id,host,path FROM link_clicks")).toEqual([{ kind: "submit", project_id: null, host: null, path }]);
});
test.each([
  ["an unknown kind", { kind: "made_up" }],
  ["a kind in the wrong case", { kind: "SOURCE", project: "jevnql-0c3246ad" }],
  ["an unknown project", { kind: "source", project: "no-such-project" }],
  ["a project kind with no project", { kind: "source" }],
  ["a site-wide kind that names a project", { kind: "submit", project: "jevnql-0c3246ad" }],
  ["a project id that is not a string", { kind: "source", project: 7 }],
  ["an empty project id", { kind: "source", project: "" }],
  ["a prototype key as a project id", { kind: "source", project: "__proto__" }],
  ["a body with no kind", {}],
  ["a body that is not an object", ["source"]],
  ["null", null],
  ["text that is not JSON", "kind=submit"],
  ["an empty body", ""],
])("a click with %s is rejected and stores nothing", async (_name, body) => {
  expect((await click(body)).status).toBe(400);
  expect(await rows("SELECT * FROM link_clicks")).toEqual([]);
});
test("a click body is limited in bytes, not characters", async () => {
  expect((await click(`{"kind":"submit","project":"${"\u00e9".repeat(250)}"}`)).status).toBe(413);
});
test("a click sent from another site is refused", async () => {
  expect((await click({ kind: "submit" }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
  expect((await click({ kind: "submit" }, { "sec-fetch-site": "same-site" })).status).toBe(403);
  expect(await rows("SELECT * FROM link_clicks")).toEqual([]);
});
test.each([
  ["a crawler", { "user-agent": "Googlebot/2.1" }, {}],
  ["the admin", { cookie: "CF_Authorization=opaque" }, {}],
  ["a preview deployment", {}, { APP_ENV: "preview" }],
  ["a visitor who cannot be hashed", {}, { VISITOR_HASH_SECRET: "" }],
])("a click from %s is answered normally and not stored", async (_name, extra, overrides) => {
  expect((await click({ kind: "submit" }, extra as Record<string, string>, overrides)).status).toBe(204);
  expect(await rows("SELECT * FROM link_clicks")).toEqual([]);
});
test("one address is limited to 60 clicks a minute, whatever else others and bad requests do", async () => {
  const from = (ip: string, body: unknown = { kind: "submit" }) => click(body, { "cf-connecting-ip": ip });
  await Promise.all(Array.from({ length: 80 }, () => from("198.51.100.20", { kind: "made_up" })));
  await Promise.all(Array.from({ length: 60 }, () => from("198.51.100.7")));
  expect((await from("198.51.100.7")).status).toBe(429);
  expect((await from("198.51.100.8")).status).toBe(204);
  expect((await from("198.51.100.20")).status).toBe(204);
});
test("a click is answered with an error when the database fails", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const broken = { prepare() { throw new Error("D1 unavailable"); }, batch() { throw new Error("D1 unavailable"); } };
  expect((await click({ kind: "submit" }, {}, { DB: broken })).status).toBe(502);
});

test("the live feed returns recent visits with a flag, newest first, and never a hash", async () => {
  const store = new D1Store(DB);
  await store.recordVisit({ country: "GB", path: "/submit", visitorHash: "one", ref: null, referrerHost: "(direct)" }, Date.now() * 1000 - 2_000_000);
  await store.recordVisit({ country: null, path: "/", visitorHash: "two", ref: null, referrerHost: "(direct)" }, Date.now() * 1000 - 1_000_000);
  const response = await call("/api/visitor-events", { headers: { "cf-connecting-ip": "192.0.2.50" } });
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(await response.json()).toEqual({ events: [
    { id: expect.any(Number), country: null, flag: null, path: "/", createdAt: expect.any(String) },
    { id: expect.any(Number), country: "GB", flag: "\ud83c\uddec\ud83c\udde7", path: "/submit", createdAt: expect.any(String) },
  ] });
});
test("the live feed is limited to 30 polls a minute per address", async () => {
  const poll = (ip: string) => call("/api/visitor-events", { headers: { "cf-connecting-ip": ip } });
  await Promise.all(Array.from({ length: 30 }, () => poll("192.0.2.60")));
  expect((await poll("192.0.2.60")).status).toBe(429);
  expect((await poll("192.0.2.61")).status).toBe(200);
});

const submission = {
  name: "jev-guard", description: "Security classifier for coding-agent tool calls.",
  category: "security / guardrails", sourceLink: "https://github.com/leepokai/jev-guard",
};
const submit = (body: unknown, ip: string) => call("/api/submit", {
  method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { "cf-connecting-ip": ip },
}, { SUBMISSIONS_ENABLED: "true", GITHUB_SUBMIT_TOKEN: "fixture-token" });

/** A small GitHub: branches exist once created, a file needs its branch, and a pull request needs both. */
function fakeGitHub({ refusePullRequests = false } = {}) {
  const branches = new Map<string, Record<string, string>>([["main", {}]]);
  const pulls: { title: string; head: string }[] = [];
  const requests: string[] = [];
  const answer = (status: number, body: unknown = {}) => new Response(status === 204 ? null : JSON.stringify(body), { status });
  vi.stubGlobal("fetch", async (address: string, init: RequestInit = {}) => {
    const path = new URL(address).pathname.replace("/repos/theSekyi/jevusecases", "");
    requests.push(path);
    const body = init.body ? JSON.parse(String(init.body)) : {};
    if (path === "/git/ref/heads/main") return answer(200, { object: { sha: "base" } });
    if (path === "/git/refs") { branches.set(body.ref.replace("refs/heads/", ""), {}); return answer(201); }
    if (path.startsWith("/contents/")) {
      const files = branches.get(body.branch);
      if (!files) return answer(404);
      files[path.replace("/contents/", "")] = Buffer.from(body.content, "base64").toString("utf8");
      return answer(201);
    }
    if (path === "/pulls") {
      if (refusePullRequests || !branches.has(body.head)) return answer(422);
      pulls.push({ title: body.title, head: body.head });
      return answer(201, { html_url: `https://github.com/theSekyi/jevusecases/pull/${pulls.length}` });
    }
    if (init.method === "DELETE") { branches.delete(path.replace("/git/refs/heads/", "")); return answer(204); }
    return answer(404);
  });
  return { branches, pulls, requests };
}

test("a valid submission opens a pull request that holds the entry", async () => {
  const github = fakeGitHub();
  const response = await submit(submission, "203.0.113.1");
  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({ success: true, prUrl: "https://github.com/theSekyi/jevusecases/pull/1" });
  expect(github.pulls).toEqual([{ title: "Add submitted project: jev-guard", head: expect.stringMatching(/^submission\/jev-guard-/) }]);
  const [entry] = Object.values(github.branches.get(github.pulls[0].head)!);
  expect(JSON.parse(entry)).toMatchObject({ project: "jev-guard", github: "https://github.com/leepokai/jev-guard" });
});
test.each([
  ["a missing name", { ...submission, name: "" }, "validation_failed"],
  ["a source on a host that is not allowed", { ...submission, sourceLink: "https://evil.example.com/malware" }, "validation_failed"],
  ["text that is not JSON", "not json", "invalid_json"],
])("a submission with %s is rejected without reaching GitHub", async (_name, body, error) => {
  const github = fakeGitHub();
  const response = await submit(body, "203.0.113.2");
  expect(response.status).toBe(400);
  expect((await response.json()).error).toBe(error);
  expect(github.requests).toEqual([]);
});
test("a submission GitHub refuses is reported, and its branch is removed", async () => {
  const github = fakeGitHub({ refusePullRequests: true });
  expect((await submit(submission, "203.0.113.3")).status).toBe(502);
  expect([...github.branches.keys()]).toEqual(["main"]);
});
test("one address can submit five times an hour, counted by its real address and not a forwarded one", async () => {
  const github = fakeGitHub();
  const accepted = await Promise.all(Array.from({ length: 5 }, () => submit(submission, "203.0.113.4")));
  expect(accepted.map((response) => response.status)).toEqual([201, 201, 201, 201, 201]);
  const requestsForFive = github.requests.length;
  const spoofed = await call("/api/submit", { method: "POST", body: JSON.stringify(submission),
    headers: { "cf-connecting-ip": "203.0.113.4", "x-forwarded-for": "9.9.9.9" } }, { SUBMISSIONS_ENABLED: "true", GITHUB_SUBMIT_TOKEN: "fixture-token" });
  expect(spoofed.status).toBe(429);
  expect(github.requests).toHaveLength(requestsForFive);
  expect((await submit(submission, "203.0.113.5")).status).toBe(201);
});
test("a submission is too large past 32 KB", async () => {
  const github = fakeGitHub();
  expect((await submit("x".repeat(32_769), "203.0.113.6")).status).toBe(413);
  expect(github.requests).toEqual([]);
});
test.each([
  ["during maintenance", { WRITE_MODE: "maintenance", SUBMISSIONS_ENABLED: "true" }],
  ["while submissions are off", { WRITE_MODE: "normal", SUBMISSIONS_ENABLED: "false" }],
])("a valid submission %s never reaches GitHub", async (_name, mode) => {
  const github = fakeGitHub();
  const response = await call("/api/submit", { method: "POST", body: JSON.stringify(submission) }, { ...mode, GITHUB_SUBMIT_TOKEN: "fixture-token" });
  expect(response.status).toBe(503);
  expect(github.requests).toEqual([]);
});

/** A page view as Cloudflare delivers it, with the country it worked out. */
async function visitFrom(country: string, ip: string, overrides = {}) {
  const pending: Promise<unknown>[] = [];
  const request = Object.assign(new Request("https://www.jevusecases.com/", { headers: { ...headers, "cf-connecting-ip": ip } }), { cf: { country } });
  await worker.fetch(request, { ...env, ...overrides }, { waitUntil(promise) { pending.push(promise); } });
  await Promise.all(pending);
}
test("a country is stored only when it is a real two-letter code", async () => {
  await visitFrom("GB", "192.0.2.70");
  await visitFrom("<script>", "192.0.2.71");
  expect(await rows("SELECT country FROM visitor_events ORDER BY id")).toEqual([{ country: "GB" }, { country: null }]);
});
test("one address records at most 60 visits a minute", async () => {
  // Without a hash, repeats are matched on country, so a different country each time keeps every visit distinct.
  const countries = Array.from({ length: 70 }, (_, index) => String.fromCharCode(65 + Math.floor(index / 26), 65 + (index % 26)));
  await Promise.all(countries.map((country) => visitFrom(country, "192.0.2.80", { VISITOR_HASH_SECRET: "" })));
  expect(await rows("SELECT count(*) AS count FROM visitor_events")).toEqual([{ count: 60 }]);
});
test("a large click body with no declared length is refused without being read to the end", async () => {
  let pulled = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(controller) { pulled += 1; controller.enqueue(new Uint8Array(100).fill(97)); },
  });
  expect((await call("/api/link-click", { method: "POST", body, duplex: "half" } as RequestInit)).status).toBe(413);
  expect(pulled).toBeLessThan(20);
});
test("the live feed shows at most five visits", async () => {
  const store = new D1Store(DB);
  const visit = (visitorHash: string) => store.recordVisit({ country: "GB", path: "/", visitorHash, ref: null, referrerHost: "(direct)" });
  await Promise.all(["one", "two", "three", "four", "five", "six", "seven"].map(visit));
  const response = await call("/api/visitor-events", { headers: { "cf-connecting-ip": "192.0.2.90" } });
  expect((await response.json()).events).toHaveLength(5);
});

const HOUR = 3_600_000_000;
/** Noon UTC yesterday, so nothing near it can fall on another date. */
const noon = () => (Math.floor(Date.now() / 86_400_000) * 24 - 12) * HOUR;
async function adminData() {
  const app = createWorker(async () => "owner@example.com");
  await new D1Store(DB).inviteAdmin("owner@example.com");
  const config = { ...env, ACCESS_ISSUER: "https://fixture.cloudflareaccess.com", ACCESS_AUD: "fixture-app" };
  const response = await app.fetch(new Request("https://www.jevusecases.com/api/admin"), config, { waitUntil() {} });
  expect(response.status).toBe(200);
  return response.json();
}
test("the dashboard counts people rather than requests, inside the last seven days only", async () => {
  const store = new D1Store(DB);
  const at = noon();
  const visit = (visitorHash: string, country: string, referrerHost: string, time: number) =>
    store.recordVisit({ country, path: "/", visitorHash, ref: null, referrerHost }, time);
  await visit("expired", "GB", "(direct)", at - 9 * 24 * HOUR);
  await visit("ann", "GB", "(internal)", at - 24 * HOUR);
  await visit("ann", "GB", "www.google.com", at);
  await visit("ben", "GB", "www.google.com", at);
  await visit("cat", "GB", "www.google.com", at);
  await visit("cat", "GB", "www.google.com", at + 10_000_000);
  await visit("dan", "US", "(direct)", at);
  await visit("dan", "US", "(direct)", at + 10_000_000);
  await visit("eve", "US", "(direct)", at);

  const data = await adminData();

  expect(data.summary).toEqual({ views: 8, visitors: 5, returning: 1, rows: [
    { kind: "country", country: "GB", views: 5, visitors: 3 },
    { kind: "country", country: "US", views: 3, visitors: 2 },
  ] });
  expect(data.sources).toEqual({ visitors: 5, collecting: false, partialSince: null, rows: [
    { kind: "site", label: "Google", visitors: 3 },
    { kind: "direct", label: "Direct or unknown", visitors: 2 },
  ] });
});
test("sources are marked partial from the moment tracking began, when that is inside the window", async () => {
  const at = noon();
  await new D1Store(DB).recordVisit({ country: "GB", path: "/", visitorHash: "ann", ref: null, referrerHost: "(direct)" }, at);
  expect((await adminData()).sources.partialSince).toBe(new Date(at / 1000).toISOString());
});
test("one person clicking a project repeatedly never makes it nameable", async () => {
  const store = new D1Store(DB);
  const at = noon();
  const press = (visitorHash: string, kind: string, projectId: string, host: string | null, time: number) =>
    store.recordClick({ visitorHash, kind, projectId, host, path: "/" }, time);
  await press("expired", "project_open", "jevnql-0c3246ad", null, at - 9 * 24 * HOUR);
  await press("ann", "project_open", "jevnql-0c3246ad", null, at);
  await press("ann", "project_open", "jevnql-0c3246ad", null, at + 10_000_000);
  await press("ben", "project_open", "jevnql-0c3246ad", null, at);
  await press("cat", "project_open", "jevnql-0c3246ad", null, at);
  await press("ann", "source", "jevnql-0c3246ad", "github.com", at);
  await press("ben", "tweet", "jevnql-0c3246ad", "x.com", at);
  await press("cat", "author", "jevnql-0c3246ad", "x.com", at);
  await press("ann", "project_open", "leepokai-jev-guard", null, at);
  await press("ann", "project_open", "leepokai-jev-guard", null, at + 10_000_000);
  await press("ann", "project_open", "leepokai-jev-guard", null, at + 20_000_000);

  expect((await adminData()).clicks).toEqual({ clicks: 10, clickers: 3, tooFew: false,
    kinds: [
      { kind: "project_open", label: "Opened a project", clickers: 3, clicks: 7 },
      { kind: "other", label: "Other", clickers: 3, clicks: 3 },
    ],
    projects: [{ id: "jevnql-0c3246ad", name: "JevNQL", opened: 3, followed: 3 }],
    hosts: [{ label: "Other sites", clickers: 3, other: true }],
  });
});
test("only people who opened a project count as following it", async () => {
  const store = new D1Store(DB);
  const at = noon();
  const press = (visitorHash: string, kind: string) =>
    store.recordClick({ visitorHash, kind, projectId: "jevnql-0c3246ad", host: null, path: "/" }, at);
  await press("ann", "project_open");
  await press("ben", "project_open");
  await press("cat", "project_open");
  await press("ann", "source");
  await press("ben", "source");
  await press("dan", "source");

  // Two of the three who opened it followed a link. Two is under the floor of three, so the number is withheld.
  expect((await adminData()).clicks.projects).toEqual([{ id: "jevnql-0c3246ad", name: "JevNQL", opened: 3, followed: null }]);
});
test("one person following a link repeatedly never makes its site nameable", async () => {
  const store = new D1Store(DB);
  const at = noon();
  const press = (visitorHash: string, kind: string, host: string | null, time: number) =>
    store.recordClick({ visitorHash, kind, projectId: "jevnql-0c3246ad", host, path: "/" }, time);
  await press("ann", "project_open", null, at);
  await press("ben", "project_open", null, at);
  await press("cat", "project_open", null, at);
  await press("ann", "source", "github.com", at);
  await press("ann", "source", "github.com", at + 10_000_000);
  await press("ann", "source", "github.com", at + 20_000_000);

  expect((await adminData()).clicks.hosts).toEqual([]);
});
test.each(["/no-such-page", "/p/no-such-project", "/p/%E0%A4%A", "/admin/traffic"])("a click from %s, which is not a public page, is not counted", async (path) => {
  const init = { method: "POST", body: JSON.stringify({ kind: "submit" }), headers: { referer: `https://www.jevusecases.com${path}` } };
  expect((await call("/api/link-click", init)).status).toBe(204);
  expect((await DB.prepare("SELECT count(*) AS count FROM link_clicks").all()).results).toEqual([{ count: 0 }]);
});
test("the last list page counts as a visit, and an address far past it does not", async () => {
  const last = projectPages(getProjects()).pages.length;
  await call(`/projects/page/${last}`);
  await call("/projects/page/999", { headers: { "cf-connecting-ip": "192.0.2.77" } });
  await call("/projects/page/02", { headers: { "cf-connecting-ip": "192.0.2.78" } });
  expect(await rows("SELECT path FROM visitor_events")).toEqual([{ path: `/projects/page/${last}` }]);
});
test("page one of the lists is the homepage", async () => {
  const response = await call("/projects/page/1?ref=x");
  expect(response.status).toBe(308);
  expect(response.headers.get("location")).toBe("https://www.jevusecases.com/?ref=x");
});
