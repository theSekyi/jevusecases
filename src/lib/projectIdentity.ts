import type { Metadata } from "next";
import { mainEntry } from "@/lib/duplicateProjects";
import type { Project } from "@/lib/projects";
import { SITE_NAME, SITE_URL, projectUrl } from "@/lib/site";

/** Who made a project: the X handle, or the GitHub owner when there is none. */
function maker(project: Project): string | null {
  return project.author ?? project.github?.split("/")[3] ?? null;
}

/** A name on its own is not enough: 67 names in the directory are used by more than one project. */
export function projectTitle(project: Project): string {
  const who = maker(project);
  return who ? `${project.project} by ${who}` : project.project;
}

/** How one project names itself in search results and link previews. */
export function projectMetadata(project: Project): Metadata {
  const title = projectTitle(project);
  const { description } = project;
  const url = projectUrl(mainEntry(project.id));
  return {
    title: `${title} | Jev use case`,
    description,
    alternates: { canonical: url },
    openGraph: { siteName: SITE_NAME, type: "website", url, title, description },
    twitter: { card: "summary_large_image", title, description },
  };
}

/** The trail shown at the top of a project's page, for search results. "<" is escaped so a name can't close the script tag. */
export function breadcrumbJsonLd(project: Project): string {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "All projects", item: `${SITE_URL}/` },
      { "@type": "ListItem", position: 2, name: project.project, item: projectUrl(project.id) },
    ],
  }).replace(/</g, "\\u003c");
}
