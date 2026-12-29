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
  contains?: string[];
  lacks?: string;
  location?: string;
}

const PORT = 8799;
const MISSING = "This page doesn&#x27;t exist";
/** The structured data that names the whole site. Only the homepage may carry it. */
const SITE_IDENTITY = '"@type":"WebSite"';
const projects = JSON.parse(readFileSync("src/data/worker-projects.json", "utf8")) as { id: string }[];
const project = projects[0].id;

const CHECKS: RouteCheck[] = [
  {
    path: "/", status: 200, type: "text/html",
    contains: [
      `<title>Jev Use Cases and Examples | ${projects.length.toLocaleString("en-US")} Projects</title>`,
      '<link rel="canonical" href="https://www.jevusecases.com"/>',
      '<meta property="og:url" content="https://www.jevusecases.com"/>',
      '<meta property="og:site_name" content="jevusecases"/>',
      '<script type="application/ld+json">{"@context":"https://schema.org","@type":"WebSite","name":"jevusecases","url":"https://www.jevusecases.com/"}</script>',
    ],
  },
  { path: `/p/${project}`, status: 200, type: "text/html", contains: [`<link rel="canonical" href="https://www.jevusecases.com/p/${project}"/>`], lacks: SITE_IDENTITY },
  { path: `/p/${project}/opengraph-image`, status: 200, type: "image/png" },
  { path: "/opengraph-image", status: 200, type: "image/png" },
  { path: "/submit", status: 200, type: "text/html", lacks: SITE_IDENTITY },
  { path: "/privacy", status: 200, type: "text/html", lacks: SITE_IDENTITY },
  { path: "/privacy.html", status: 307, location: "/privacy" },
  { path: "/privacy/", status: 307, location: "/privacy" },
  { path: "/p/does-not-exist", status: 404, type: "text/html", contains: [MISSING], lacks: SITE_IDENTITY },
  { path: "/p/does-not-exist/opengraph-image", status: 404, type: "text/html", contains: [MISSING], lacks: SITE_IDENTITY },
  { path: `/p/${project.toUpperCase()}`, status: 404, type: "text/html", contains: [MISSING], lacks: SITE_IDENTITY },
  { path: "/no-such-page", status: 404, type: "text/html", contains: ['href="/"'] },
  { path: "/projects/page/1", status: 308, location: `http://localhost:${PORT}/` },
  { path: "/projects/page/9999", status: 404, type: "text/html", contains: [MISSING] },
  { path: "/projects/page/2", status: 200, type: "text/html", contains: ['<link rel="canonical" href="https://www.jevusecases.com/projects/page/2"/>'], lacks: SITE_IDENTITY },
  { path: "/sitemap.xml", status: 200, type: "application/xml" },
  { path: "/robots.txt", status: 200, type: "text/plain", contains: ["User-Agent: *\nAllow: /\n", "Sitemap: https://www.jevusecases.com/sitemap.xml"], lacks: "Disallow" },
  { path: "/api/no-such-route", status: 404, type: "application/json", contains: ['"not_found"'] },
  { path: "/admin", status: 401, type: "application/json", contains: ['"unauthorized"'] },
  { path: "/admin.html", status: 401, type: "application/json", contains: ['"unauthorized"'] },
  { path: "/admin/no-such-page", status: 401, type: "application/json", contains: ['"unauthorized"'] },
];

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
  if (method === "GET") {
    for (const text of check.contains ?? []) if (!body.includes(text)) problems.push(`does not contain ${text}`);
    if (check.lacks && body.includes(check.lacks)) problems.push(`contains ${check.lacks}`);
  }
  return problems.map((problem) => `${method} ${check.path}: ${problem}`);
}

function visitedPaths(): string[] {
  const [{ results }] = JSON.parse(wrangler("d1", "execute", "DB", ...local, "--json", "--command", "SELECT path FROM visitor_events"));
  return (results as { path: string }[]).map((row) => row.path);
}

/** Follows ordinary links from the homepage, as a crawler without scripts would, for two steps. */
async function unreachableProjects(): Promise<string[]> {
  const problems: string[] = [];
  const linksOn = async (path: string) => {
    const response = await fetch(`http://localhost:${PORT}${path}`, { redirect: "manual" });
    if (response.status !== 200) problems.push(`${path} is linked but answers ${response.status}`);
    const html = (await response.text()).replace(/<script[\s\S]*?<\/script>/g, "");
    return [...html.matchAll(/<a\s[^>]*?href="(\/[^"#?]*)"/g)].map((match) => match[1]);
  };
  const reached = new Set(await linksOn("/"));
  for (const path of [...reached].filter((path) => path.startsWith("/projects/page/"))) {
    for (const link of await linksOn(path)) reached.add(link);
  }
  // The sitemap is compared with what links alone reach, so neither can hide a gap in the other.
  const xml = await (await fetch(`http://localhost:${PORT}/sitemap.xml`)).text();
  const listed = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
  const linked = [...reached].filter((path) => path === "/" || path.startsWith("/p/") || path.startsWith("/projects/page/"));
  const expected = new Set(linked.map((path) => `https://www.jevusecases.com${path}`));
  if (new Set(listed).size !== listed.length) problems.push("the sitemap lists an address twice");
  for (const url of listed) if (!expected.has(url)) problems.push(`the sitemap lists ${url}, which nothing links to`);
  for (const url of expected) if (!listed.includes(url)) problems.push(`the sitemap leaves out ${url}`);
  const missed = projects.filter(({ id }) => !reached.has(`/p/${id}`));
  if (missed.length) problems.push(`${missed.length} projects are more than two links from the homepage: ${missed.slice(0, 5).map(({ id }) => id).join(", ")}`);
  return problems;
}

async function ready(): Promise<void> {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (server.exitCode !== null) break;
    try {
      await fetch(`http://localhost:${PORT}/api/no-such-route`);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw new Error(`The local Worker did not start:\n${output.slice(-2000)}`);
}

wrangler("d1", "migrations", "apply", "DB", ...local);
// As production, because only production records visits. The database is still the temporary local one.
const server = spawn("npx", ["wrangler", "dev", "--port", String(PORT), ...local, "--var", "APP_ENV:production"], { detached: true, stdio: ["ignore", "pipe", "pipe"] });
let output = "";
server.stdout.on("data", (chunk) => { output += chunk; });
server.stderr.on("data", (chunk) => { output += chunk; });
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
  problems.push(...(await unreachableProjects()));
  // All of these come from one visitor within a few seconds, which counts as one visit, to the first page.
  if (visitedPaths().join(" ") !== "/") problems.push(`recorded visits to "${visitedPaths().join(" ")}", expected "/"`);
  if (problems.length) throw new Error(problems.join("\n"));
  console.log(`${CHECKS.length} addresses answer as expected to GET and HEAD, missing pages record no visit, every project is within two links of the homepage, and the sitemap lists the same pages.`);
} finally {
  if (server.exitCode === null) process.kill(-server.pid!);
  rmSync(state, { recursive: true, force: true, maxRetries: 5 });
}
