import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Checks out/ against the catalogue after a build. `next build` succeeds even when a page list comes out short,
 * and the Worker would then answer 404 for the missing projects.
 */
const PNG_SIGNATURE = "89504e470d0a1a0a";

function isPng(file: string): boolean {
  return existsSync(file) && readFileSync(file).subarray(0, 8).toString("hex") === PNG_SIGNATURE;
}

/**
 * Titles used by different projects. Search results show the title, so two alike can't be told apart. Two entries
 * for one repository are the same project entered twice, which a person has to settle, so they don't count here.
 */
export function repeatedTitles(out: string, projects: { id: string; github: string | null }[]): string[] {
  const pagesWith = new Map<string, string[]>();
  const repositories = new Map<string, Set<string>>();
  for (const { id, github } of projects) {
    const file = join(out, "p", `${id}.html`);
    const title = existsSync(file) ? (/<title>(.*?)<\/title>/.exec(readFileSync(file, "utf8"))?.[1] ?? "") : id;
    const key = title.normalize("NFKC").toLowerCase();
    pagesWith.set(key, [...(pagesWith.get(key) ?? []), id]);
    repositories.set(key, (repositories.get(key) ?? new Set()).add(github?.toLowerCase() ?? id));
  }
  return [...pagesWith].filter(([title]) => repositories.get(title)!.size > 1).map(([title, pages]) => `"${title}": ${pages.join(", ")}`);
}

/** Everything wrong with an exported site, or nothing when it holds exactly the published projects. */
export function exportProblems(out: string, ids: string[]): string[] {
  const problems: string[] = [];
  if (ids.length === 0) problems.push("The catalogue is empty");
  for (const page of ["index.html", "404.html", "submit.html", "privacy.html", "admin.html"]) {
    if (!existsSync(join(out, page))) problems.push(`${page} is missing`);
  }
  for (const id of ids) {
    if (!existsSync(join(out, "p", `${id}.html`))) problems.push(`p/${id}.html is missing`);
    if (!isPng(join(out, "p", id, "opengraph-image"))) problems.push(`p/${id}/opengraph-image is not a PNG`);
  }
  const published = new Set(ids);
  // Each project is <id>.html, <id>.txt and a folder <id>. Anything left from a removed project would still be served.
  for (const name of existsSync(join(out, "p")) ? readdirSync(join(out, "p")) : []) {
    if (!published.has(name.replace(/\.(html|txt)$/, ""))) problems.push(`p/${name} is not a published project`);
  }
  return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const projects = JSON.parse(readFileSync("src/data/worker-projects.json", "utf8")) as { id: string; github: string | null }[];
  const problems = exportProblems("out", projects.map((project) => project.id));
  if (problems.length) throw new Error(`The export is incomplete:\n${problems.slice(0, 20).join("\n")}\n(${problems.length} in total)`);
  const repeated = repeatedTitles("out", projects);
  if (repeated.length) throw new Error(`Project pages share a title:\n${repeated.join("\n")}`);
  console.log(`Export holds all ${projects.length} projects with their share images.`);
}
