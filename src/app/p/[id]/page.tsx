import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GeometricField } from "@/components/GeometricField";
import { ProjectCatalogue } from "@/components/ProjectCatalogue";
import { OpenProjectOnLoad } from "@/components/projects/OpenProjectOnLoad";
import { VisitorFeed } from "@/components/VisitorFeed";
import { getProjects } from "@/lib/projects";
import { SITE_NAME, projectUrl } from "@/lib/site";

export const dynamicParams = false;

export function generateStaticParams() {
  return getProjects().map((project) => ({ id: project.id }));
}

function findProject(id: string) {
  return getProjects().find((project) => project.id === id);
}

export async function generateMetadata({ params }: PageProps<"/p/[id]">): Promise<Metadata> {
  const project = findProject((await params).id);
  if (!project) return {};
  const title = project.author ? `${project.project} by ${project.author}` : project.project;
  return {
    title: `${title} · ${SITE_NAME}`,
    description: project.description,
    alternates: { canonical: projectUrl(project.id) },
    openGraph: { siteName: SITE_NAME, type: "website", title, description: project.description, url: projectUrl(project.id) },
    twitter: { card: "summary_large_image", title, description: project.description },
  };
}

/**
 * The same gallery as the homepage, opened on one project. The page exists so a shared link has its own
 * preview card; once it loads, the panel takes over exactly as if the project had been clicked.
 */
export default async function ProjectPage({ params }: PageProps<"/p/[id]">) {
  const project = findProject((await params).id);
  if (!project) notFound();
  return (
    <main className="flex flex-1 flex-col">
      <GeometricField />
      <ProjectCatalogue live={<VisitorFeed />} />
      <OpenProjectOnLoad id={project.id} />
    </main>
  );
}
