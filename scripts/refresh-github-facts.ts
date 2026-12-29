import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { repositoryKey } from "../src/lib/duplicateProjects.ts";
import { ENTRIES_DIR, listEntryDirs, readEntry } from "./generate-projects-data.ts";
import type { GithubFacts } from "../src/lib/githubFacts.ts";

/**
 * Refreshes src/data/github-facts.json, the dated facts shown on project pages. Run by hand and review the diff
 * before committing it: nothing schedules this, and neither the site nor its build ever calls GitHub.
 *
 * Usage: GITHUB_TOKEN=$(gh auth token) node scripts/refresh-github-facts.ts [--dry-run]
 */
const FACTS_PATH = new URL("../src/data/github-facts.json", import.meta.url);
const BATCH = 50;
const FIELDS = `nameWithOwner visibility isArchived isEmpty stargazerCount licenseInfo { spdxId name } primaryLanguage { name }
  defaultBranchRef { target { ... on Commit { committedDate } } }`;

export interface Repository {
  nameWithOwner: string;
  visibility: "PUBLIC" | "PRIVATE" | "INTERNAL";
  isArchived: boolean;
  isEmpty: boolean;
  stargazerCount: number;
  licenseInfo: { spdxId: string; name: string } | null;
  primaryLanguage: { name: string } | null;
  defaultBranchRef: { target: { committedDate?: string } | null } | null;
}
/** A repository, null when GitHub says it doesn't exist, or undefined when GitHub gave no clear answer. */
export type Lookup = Repository | null | undefined;

/**
 * What is now known about one repository. An unclear answer keeps the last good facts, with their own date. The
 * token may open repositories the public can't, so one that isn't public counts as gone and nothing about it is kept.
 */
export function nextFacts(previous: GithubFacts | undefined, found: Lookup, today: string): GithubFacts | undefined {
  if (found === undefined) return previous;
  if (found === null || found.visibility !== "PUBLIC") return { checked: today, missing: true };
  // "NOASSERTION" is GitHub saying it found a licence file that matches no known licence.
  const license = !found.licenseInfo ? null : found.licenseInfo.spdxId === "NOASSERTION" ? "Other" : found.licenseInfo.spdxId;
  return {
    checked: today,
    repository: found.nameWithOwner,
    license,
    language: found.primaryLanguage?.name ?? null,
    lastCommit: found.defaultBranchRef?.target?.committedDate?.slice(0, 10) ?? null,
    stars: found.stargazerCount,
    archived: found.isArchived,
  };
}

/**
 * Looks up a batch in one request. A repository GitHub reports as gone comes back null. Anything that failed, even
 * in one field, comes back undefined, so a hole in the answer is never read as "no licence" or "no commits".
 */
export async function lookUp(keys: string[], token: string, request: typeof fetch = fetch): Promise<Lookup[]> {
  const parts = keys.map((key, index) => {
    const [owner, name] = key.split("/").slice(3);
    return `r${index}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) { ${FIELDS} }`;
  });
  const unclear = keys.map(() => undefined);
  let answer: { data?: Record<string, Repository | null>; errors?: { type?: string; path?: string[] }[] };
  try {
    const response = await request("https://api.github.com/graphql", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "User-Agent": "jevusecases-facts" },
      body: JSON.stringify({ query: `{ ${parts.join("\n")} }` }),
    });
    if (!response.ok) return unclear;
    answer = await response.json();
  } catch {
    return unclear;
  }
  const errors = answer.errors ?? [];
  // An error that names no repository is about the whole request.
  if (errors.some((error) => !error.path?.length)) return unclear;
  return keys.map((_, index) => {
    const about = errors.filter((error) => error.path![0] === `r${index}`);
    if (about.some((error) => error.type === "NOT_FOUND" && error.path!.length === 1)) return null;
    return about.length ? undefined : (answer.data?.[`r${index}`] ?? undefined);
  });
}

export interface Refresh {
  facts: Record<string, GithubFacts>;
  counts: { found: number; moved: number; missing: number; unclear: number };
}

/**
 * Asks about every repository, a batch at a time. A batch without a clear answer keeps its last facts and the rest
 * carry on. Facts about repositories no longer in the catalogue are dropped.
 */
export async function refreshFacts(
  keys: string[],
  previous: Record<string, GithubFacts>,
  today: string,
  ask: (batch: string[]) => Promise<Lookup[]>,
): Promise<Refresh> {
  const facts: Refresh["facts"] = {};
  const counts = { found: 0, moved: 0, missing: 0, unclear: 0 };
  for (let start = 0; start < keys.length; start += BATCH) {
    const batch = keys.slice(start, start + BATCH);
    const answers = await ask(batch);
    batch.forEach((key, index) => {
      const answer = answers[index];
      const isPublic = answer?.visibility === "PUBLIC";
      counts[isPublic ? "found" : answer === undefined ? "unclear" : "missing"] += 1;
      if (isPublic && `https://github.com/${answer.nameWithOwner.toLowerCase()}` !== key) counts.moved += 1;
      const next = nextFacts(previous[key], answer, today);
      if (next) facts[key] = next;
    });
  }
  return { facts, counts };
}

/** Repositories last checked before `since`, oldest first. A refresh leaves some behind when GitHub gives no clear answer. */
export function staleFacts(facts: Record<string, GithubFacts>, since: string): string[] {
  return Object.keys(facts)
    .filter((key) => facts[key].checked < since)
    .sort((a, b) => (facts[a].checked < facts[b].checked ? -1 : 1));
}

async function main(dryRun: boolean) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("Set GITHUB_TOKEN, for example: GITHUB_TOKEN=$(gh auth token)");
  const projects = listEntryDirs(ENTRIES_DIR).map((name) => readEntry(ENTRIES_DIR, name)).filter((entry) => entry.is_build);
  const keys = [...new Set(projects.map((project) => repositoryKey(project.github)))].filter((key) => key !== null).sort();
  const previous: Record<string, GithubFacts> = existsSync(FACTS_PATH) ? JSON.parse(readFileSync(FACTS_PATH, "utf8")) : {};
  const today = new Date().toISOString().slice(0, 10);

  const { facts, counts } = await refreshFacts(keys, previous, today, (batch) => lookUp(batch, token));
  console.log(`${keys.length} repositories: ${counts.found} found (${counts.moved} under a new name), ${counts.missing} gone or not public, ${counts.unclear} without a clear answer.`);
  if (counts.unclear) {
    const stale = staleFacts(facts, today);
    console.error(`GitHub gave no clear answer for ${counts.unclear}, perhaps a rate limit. ${stale.length} keep older facts${stale.length ? `, the oldest from ${facts[stale[0]].checked}` : ""}. Run this again later.`);
    process.exitCode = 1;
  }
  if (dryRun) return console.log("Dry run: nothing written.");
  // One repository to a line, so a refresh shows up as a readable diff.
  const lines = Object.entries(facts).map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)}`);
  writeFileSync(FACTS_PATH, `{\n${lines.join(",\n")}\n}\n`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await main(process.argv.includes("--dry-run"));
}
