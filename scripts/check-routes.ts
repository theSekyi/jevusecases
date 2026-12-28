import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * Serves the built site through the real Worker and Cloudflare's own asset handling, on this machine, and checks
 * what each kind of address answers. `next dev` serves missing pages, types and redirects differently, so it can't
 * show these. Nothing here reaches Cloudflare: the database is a temporary local one.
 *
 * Usage: npm run build && npm run check:routes
 */
interface RouteCheck {
  path: string;
  method?: "GET" | "HEAD";
  status: number;
  type?: string;
  contains?: string;
  location?: string;
}

const MISSING = "This page doesn&#x27;t exist";
const project = (JSON.parse(readFileSync("src/data/worker-projects.json", "utf8")) as { id: string }[])[0].id;

const CHECKS: RouteCheck[] = [
  { path: "/", status: 200, type: "text/html", contains: '<link rel="canonical" href="https://www.jevusecases.com"/>' },
  { path: `/p/${project}`, status: 200, type: "text/html", contains: `<link rel="canonical" href="https://www.jevusecases.com/p/${project}"/>` },
  { path: `/p/${project}/opengraph-image`, status: 200, type: "image/png" },
  { path: "/opengraph-image", status: 200, type: "image/png" },
  { path: "/submit", status: 200, type: "text/html" },
  { path: "/privacy", status: 200, type: "text/html" },
  { path: "/privacy.html", status: 307, location: "/privacy" },
  { path: "/privacy/", status: 307, location: "/privacy" },
  { path: "/p/does-not-exist", status: 404, type: "text/html", contains: MISSING },
  { path: "/p/does-not-exist/opengraph-image", status: 404, type: "text/html", contains: MISSING },
  { path: `/p/${project.toUpperCase()}`, status: 404, type: "text/html", contains: MISSING },
  { path: "/no-such-page", status: 404, type: "text/html", contains: 'href="/"' },
  { path: "/api/no-such-route", status: 404, type: "application/json", contains: '"not_found"' },
  { path: "/admin", status: 401, type: "application/json", contains: '"unauthorized"' },
  { path: "/admin.html", status: 401, type: "application/json", contains: '"unauthorized"' },
  { path: "/admin/no-such-page", status: 401, type: "application/json", contains: '"unauthorized"' },
];

const PORT = 8799;
const state = mkdtempSync(join(tmpdir(), "jev-routes-"));
const local = ["--local", "--persist-to", state];
const wrangler = (...args: string[]) => execFileSync("npx", ["wrangler", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

async function problemsWith(check: RouteCheck): Promise<string[]> {
  const method = check.method ?? "GET";
  const response = await fetch(`http://localhost:${PORT}${check.path}`, {
    method, redirect: "manual", headers: { "User-Agent": "Mozilla/5.0" },
  });
  const body = await response.text();
  const problems: string[] = [];
  const type = response.headers.get("content-type") ?? "none";
  if (response.status !== check.status) problems.push(`status ${response.status}, expected ${check.status}`);
  if (check.type && !type.startsWith(check.type)) problems.push(`type ${type}, expected ${check.type}`);
  if (check.location && response.headers.get("location") !== check.location) problems.push(`location ${response.headers.get("location")}, expected ${check.location}`);
  if (method === "HEAD" && body !== "") problems.push("a HEAD answer has a body");
  if (method === "GET" && check.contains && !body.includes(check.contains)) problems.push(`does not contain ${check.contains}`);
  return problems.map((problem) => `${method} ${check.path}: ${problem}`);
}

function visitedPaths(): string[] {
  const [{ results }] = JSON.parse(wrangler("d1", "execute", "DB", ...local, "--json", "--command", "SELECT path FROM visitor_events"));
  return (results as { path: string }[]).map((row) => row.path);
}

async function ready(): Promise<void> {
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      await fetch(`http://localhost:${PORT}/api/no-such-route`);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw new Error("The local Worker did not start");
}

wrangler("d1", "migrations", "apply", "DB", ...local);
// As production, because only production records visits. The database is still the temporary local one.
const server = spawn("npx", ["wrangler", "dev", "--port", String(PORT), ...local, "--var", "APP_ENV:production"], { detached: true, stdio: "ignore" });
try {
  await ready();
  const problems: string[] = [];
  const run = async (checks: RouteCheck[]) => {
    for (const check of checks) {
      problems.push(...(await problemsWith({ ...check, method: "HEAD" })), ...(await problemsWith(check)));
    }
  };
  await run(CHECKS.filter((check) => check.status !== 200));
  if (visitedPaths().length) problems.push(`addresses without a page were recorded as visits: ${visitedPaths().join(" ")}`);
  await run(CHECKS.filter((check) => check.status === 200));
  // All of these come from one visitor within a few seconds, which counts as one visit, to the first page.
  if (visitedPaths().join(" ") !== "/") problems.push(`recorded visits to "${visitedPaths().join(" ")}", expected "/"`);
  if (problems.length) throw new Error(problems.join("\n"));
  console.log(`${CHECKS.length} addresses answer as expected to GET and HEAD, and missing pages record no visit.`);
} finally {
  process.kill(-server.pid!);
  rmSync(state, { recursive: true, force: true, maxRetries: 5 });
}
