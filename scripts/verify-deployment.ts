import { execFileSync } from "node:child_process";

/**
 * Proves what a deployment left running: the version Cloudflare serves must carry this commit in its message,
 * and the public pages must answer. A finished `wrangler deploy` shows neither.
 *
 * Usage: node scripts/verify-deployment.ts <preview|production> <commit>
 */
const [target, commit] = process.argv.slice(2);
if (!["preview", "production"].includes(target) || !commit) {
  throw new Error("Usage: node scripts/verify-deployment.ts <preview|production> <commit>");
}
const config = target === "production" ? "wrangler.production.jsonc" : "wrangler.jsonc";

function wrangler(...args: string[]) {
  return JSON.parse(execFileSync("npx", ["wrangler", ...args, "--config", config, "--json"], { encoding: "utf8" }));
}

const { versions } = wrangler("deployments", "status") as { versions: { version_id: string; percentage: number }[] };
if (versions.length !== 1 || versions[0].percentage !== 100) {
  throw new Error(`Expected one version serving all traffic, found ${JSON.stringify(versions)}`);
}
const versionId = versions[0].version_id;
const message = wrangler("versions", "view", versionId).annotations?.["workers/message"];
if (message !== commit) throw new Error(`Active version ${versionId} was deployed from "${message}", not ${commit}`);
console.log(`Version ${versionId} serves all ${target} traffic from ${commit}`);

// Preview sits behind Cloudflare Access, so only production answers an anonymous request. The user agent
// matches the Worker's crawler rule, which keeps these requests out of the visitor numbers.
const pages: [string, number][] = [
  ["https://www.jevusecases.com/", 200],
  ["https://www.jevusecases.com/p/jevnql-0c3246ad", 200],
  ["https://www.jevusecases.com/submit", 200],
  ["https://www.jevusecases.com/privacy", 200],
  ["https://www.jevusecases.com/p/does-not-exist", 404],
  ["https://www.jevusecases.com/admin", 302],
  ["https://jevusecases.com/privacy", 308],
];
if (target === "production") {
  const failures: string[] = [];
  for (const [url, expected] of pages) {
    const { status } = await fetch(url, { redirect: "manual", headers: { "User-Agent": "jevusecases-deploy-check-bot" } });
    console.log(`${status} ${url}`);
    if (status !== expected) failures.push(`${url} answered ${status}, expected ${expected}`);
  }
  if (failures.length) throw new Error(failures.join("\n"));
}
