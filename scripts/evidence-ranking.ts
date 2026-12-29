import { registerHooks } from "node:module";
import { hasNumbers, projectFacts } from "../src/lib/projectFacts.ts";
import type { Project } from "../src/lib/projects.ts";
import { ENTRIES_DIR, listEntryDirs, readEntry } from "./generate-projects-data.ts";

/**
 * A prototype: ranks projects by how well their evidence is supported, instead of by how much they claim. The site
 * doesn't use it. Run it to compare the two orders: node scripts/evidence-ranking.ts
 */

/** From strongest to weakest. "unsupported" covers claims whose source is missing, unreadable or only an opinion. */
export type Support = "independent" | "documented" | "single-run" | "unsupported";
export interface Review {
  support: Support;
  /** Where the reviewer read it. */
  source: string;
  checked: string;
}

/** Each project that claims something, as reviewed by hand. One that isn't here counts as unsupported. */
export const REVIEWS: Readonly<Record<string, Review>> = {
  "jevnql-0c3246ad": { support: "documented", source: "the repository's own benchmark report, on synthetic data", checked: "2026-12-28" },
  "leepokai-jev-guard": { support: "documented", source: "the README: median of 21 calls", checked: "2026-12-28" },
  "gregpr07-jev-ultrafast": { support: "single-run", source: "docs/performance.md: one recorded run", checked: "2026-12-28" },
  "lazyide-the-lazyide": { support: "single-run", source: "docs/JEV.md: one live example", checked: "2026-12-28" },
};

const WEIGHT: Record<Support, number> = { independent: 8, documented: 4, "single-run": 2, unsupported: 0 };
const STALE_AFTER_DAYS = 365;

/** Support counts in full for a year after it was read, then half: a project may have changed since. */
export function supportScore(project: Project, review: Review | undefined, today: string): number {
  if (projectFacts(project).length === 0) return 0;
  const weight = WEIGHT[review?.support ?? "unsupported"];
  const age = review ? (Date.parse(today) - Date.parse(review.checked)) / 86_400_000 : 0;
  return age > STALE_AFTER_DAYS ? weight / 2 : weight;
}

/** Best supported first. Only between projects with equal support does a recipe count, then the date and the name. */
export function rankBySupport(projects: Project[], reviews: Readonly<Record<string, Review>>, today: string): Project[] {
  const score = new Map(projects.map((project) => [project.id, supportScore(project, reviews[project.id], today)]));
  return [...projects].sort(
    (a, b) =>
      score.get(b.id)! - score.get(a.id)! ||
      Number(b.recipe !== null) - Number(a.recipe !== null) ||
      b.date_found.localeCompare(a.date_found) ||
      a.project.localeCompare(b.project, "en") ||
      (a.id < b.id ? -1 : 1),
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  // The site's modules import each other as "@/lib/...", which only its own build understands.
  registerHooks({ resolve: (name, context, next) => next(name.startsWith("@/") ? new URL(`../src/${name.slice(2)}.ts`, import.meta.url).href : name, context) });
  const { sortProjects } = await import("../src/lib/projectSearch.ts");
  const { PAGE_SIZE } = await import("../src/lib/projectPages.ts");
  const projects = listEntryDirs(ENTRIES_DIR).map((name) => readEntry(ENTRIES_DIR, name)).filter((entry) => entry.is_build);
  const today = new Date().toISOString().slice(0, 10);
  const before = sortProjects(projects, "evidence");
  const after = rankBySupport(projects, REVIEWS, today);
  const place = (order: Project[], id: string) => order.findIndex((project) => project.id === id) + 1;
  console.log("Projects that claim something, in the proposed order (now -> proposed):");
  for (const project of after.filter((project) => projectFacts(project).length > 0)) {
    console.log(`${String(place(before, project.id)).padStart(4)} -> ${String(place(after, project.id)).padEnd(4)} ${project.project} | ${REVIEWS[project.id]?.support ?? "unsupported"}${hasNumbers(project) ? "" : ", no measurement"}`);
  }
  // The featured project sits above the lists and takes no place in them.
  const pageOf = (order: Project[]) => {
    const featured = order.find((project) => projectFacts(project).length > 0);
    const listed = order.filter((project) => project !== featured);
    return new Map(order.map((project) => [project.id, project === featured ? 0 : Math.floor(listed.indexOf(project) / PAGE_SIZE) + 1]));
  };
  const [pagesBefore, pagesAfter] = [pageOf(before), pageOf(after)];
  const moved = projects.filter((project) => pagesBefore.get(project.id) !== pagesAfter.get(project.id));
  console.log(`Featured project: ${pagesBefore.get(after[0].id) === 0 ? "the same" : "different"}. ${moved.length} of ${projects.length} projects would move to another list page.`);
}
