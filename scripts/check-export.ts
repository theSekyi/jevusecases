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
  const projects = JSON.parse(readFileSync("src/data/worker-projects.json", "utf8")) as { id: string }[];
  const problems = exportProblems("out", projects.map((project) => project.id));
  if (problems.length) throw new Error(`The export is incomplete:\n${problems.slice(0, 20).join("\n")}\n(${problems.length} in total)`);
  console.log(`Export holds all ${projects.length} projects with their share images.`);
}
