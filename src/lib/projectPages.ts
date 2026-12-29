import { featuredProject, sortProjects } from "@/lib/projectSearch";
import type { Project } from "@/lib/projects";

/** Divides evenly into the grid's one, two and three columns, so every full page ends on a full row. */
export const PAGE_SIZE = 48;

/**
 * The whole directory in its default order, cut into pages. The featured project sits above page one and is not
 * repeated in the grid. There is always a first page, even with nothing on it.
 */
export function projectPages(projects: Project[]): { featured: Project | null; pages: Project[][] } {
  const featured = featuredProject(projects);
  const rest = sortProjects(projects, "evidence").filter((project) => project.id !== featured?.id);
  const pages: Project[][] = [];
  for (let start = 0; start < Math.max(rest.length, 1); start += PAGE_SIZE) pages.push(rest.slice(start, start + PAGE_SIZE));
  return { featured, pages };
}

/** Page one is the homepage. */
export function listPath(page: number): string {
  return page === 1 ? "/" : `/projects/page/${page}`;
}
