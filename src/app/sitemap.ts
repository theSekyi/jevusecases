import { benchmarkPath } from "@/lib/commandBenchmark";
import { routingPath } from "@/lib/routingGuide";
import type { MetadataRoute } from "next";
import { mainEntry } from "@/lib/duplicateProjects";
import { listPath, projectPages } from "@/lib/projectPages";
import { getProjects } from "@/lib/projects";
import { SITE_URL, projectUrl } from "@/lib/site";

export const dynamic = "force-static";

/**
 * Every published project, once, and the lists that lead to them. There are no dates, because the catalogue doesn't record
 * when an entry last changed, and a wrong date is worse than none. Submit and privacy are left out: nobody looks for
 * them in a search engine, though it may still index them.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const projects = getProjects();
  const lists = projectPages(projects).pages.map((_, index) => ({ url: `${SITE_URL}${listPath(index + 1)}` }));
  const articles = [routingPath, benchmarkPath].map((path) => ({ url: SITE_URL + path }));
  const entries = projects.filter((project) => mainEntry(project.id) === project.id);
  return [...lists, ...articles, ...entries.map((project) => ({ url: projectUrl(project.id) }))];
}
