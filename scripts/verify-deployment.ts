import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

/**
 * Proves what a deployment left running: the version Wrangler just uploaded serves all traffic, it carries this
 * commit, and the public site answers with this build. A finished `wrangler deploy` shows none of these.
 *
 * Usage: node scripts/verify-deployment.ts <preview|production> <commit> <wrangler output file>
 */
export interface ActiveDeployment {
  versions: { version_id: string; percentage: number }[];
}

/** The version ID in the newline-delimited JSON that Wrangler writes to WRANGLER_OUTPUT_FILE_PATH. */
export function uploadedVersion(output: string): string {
  const entries = output.split("\n").filter(Boolean).map((line) => JSON.parse(line) as { type: string; version_id?: string });
  const versionId = entries.findLast((entry) => entry.type === "deploy")?.version_id;
  if (!versionId) throw new Error("Wrangler reported no deployed version");
  return versionId;
}

/** What is wrong with the active version, or nothing when it is the uploaded one, built from this commit. */
export function versionProblems(active: ActiveDeployment, uploaded: string, message: string | undefined, commit: string): string[] {
  const problems: string[] = [];
  const [version] = active.versions;
  if (active.versions.length !== 1 || version.percentage !== 100) problems.push(`Traffic is split: ${JSON.stringify(active.versions)}`);
  if (version?.version_id !== uploaded) problems.push(`Active version is ${version?.version_id}, but ${uploaded} was uploaded`);
  if (message !== commit) problems.push(`Active version was deployed from "${message}", not ${commit}`);
  return problems;
}

interface PageCheck {
  url: string;
  status: number;
  /** The exact Location header. */
  location?: string;
  /** The Location header without its query string, for Access, which signs a new query each time. */
  locationWithoutQuery?: string;
  /** The page must contain this text. */
  contains?: string;
}

export function productionChecks(buildId: string): PageCheck[] {
  return [
    { url: "https://www.jevusecases.com/", status: 200, contains: buildId },
    { url: "https://www.jevusecases.com/p/jevnql-0c3246ad", status: 200, contains: buildId },
    { url: "https://www.jevusecases.com/submit", status: 200, contains: buildId },
    { url: "https://www.jevusecases.com/privacy", status: 200, contains: buildId },
    { url: "https://www.jevusecases.com/p/does-not-exist", status: 404, contains: "This page doesn&#x27;t exist" },
    {
      url: "https://www.jevusecases.com/admin", status: 302,
      locationWithoutQuery: "https://yellow-rain-d3b4.cloudflareaccess.com/cdn-cgi/access/login/www.jevusecases.com",
    },
    { url: "https://jevusecases.com/privacy?ref=check", status: 308, location: "https://www.jevusecases.com/privacy?ref=check" },
  ];
}

/** Requests each page and lists every answer that differs from what was expected. */
export async function pageProblems(checks: PageCheck[], request: typeof fetch = fetch): Promise<string[]> {
  const problems: string[] = [];
  for (const { url, status, location, locationWithoutQuery, contains } of checks) {
    // This user agent matches the Worker's crawler rule, which keeps these requests out of the visitor numbers.
    const response = await request(url, { redirect: "manual", headers: { "User-Agent": "jevusecases-deploy-check-bot" } });
    const target = response.headers.get("location") ?? "";
    if (response.status !== status) problems.push(`${url} answered ${response.status}, expected ${status}`);
    else if (location && target !== location) problems.push(`${url} redirects to ${target}, expected ${location}`);
    else if (locationWithoutQuery && target.split("?")[0] !== locationWithoutQuery) problems.push(`${url} does not redirect to ${locationWithoutQuery}`);
    else if (contains && !(await response.text()).includes(contains)) problems.push(`${url} does not contain ${contains}`);
  }
  return problems;
}

async function main([target, commit, outputFile]: string[]) {
  if (!["preview", "production"].includes(target) || !commit || !outputFile) {
    throw new Error("Usage: node scripts/verify-deployment.ts <preview|production> <commit> <wrangler output file>");
  }
  const config = target === "production" ? "wrangler.production.jsonc" : "wrangler.jsonc";
  const wrangler = (...args: string[]) =>
    JSON.parse(execFileSync("npx", ["wrangler", ...args, "--config", config, "--json"], { encoding: "utf8" }));

  const uploaded = uploadedVersion(readFileSync(outputFile, "utf8"));
  const message = wrangler("versions", "view", uploaded).annotations?.["workers/message"];
  const problems = versionProblems(wrangler("deployments", "status"), uploaded, message, commit);
  if (problems.length) throw new Error(problems.join("\n"));
  console.log(`Version ${uploaded} serves all ${target} traffic from ${commit}`);

  // Preview sits behind Cloudflare Access, so only production answers an anonymous request.
  if (target !== "production") return;
  const checks = productionChecks(readFileSync(".next/BUILD_ID", "utf8").trim());
  let failures = await pageProblems(checks);
  // A new version takes a moment to reach every Cloudflare location.
  for (let attempt = 1; failures.length && attempt < 6; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    failures = await pageProblems(checks);
  }
  if (failures.length) throw new Error(failures.join("\n"));
  console.log(`${checks.length} public pages answer as expected`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main(process.argv.slice(2));
}
