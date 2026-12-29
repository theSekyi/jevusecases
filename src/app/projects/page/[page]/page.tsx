import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GeometricField } from "@/components/GeometricField";
import { PageNav } from "@/components/projects/PageNav";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { PAGE_SIZE, listPath, projectPages } from "@/lib/projectPages";
import { getProjects } from "@/lib/projects";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const dynamicParams = false;

const { featured, pages } = projectPages(getProjects());

export function generateStaticParams() {
  return pages.slice(1).map((_, index) => ({ page: String(index + 2) }));
}

export async function generateMetadata({ params }: PageProps<"/projects/page/[page]">): Promise<Metadata> {
  const page = Number((await params).page);
  const title = `Jev projects, page ${page} of ${pages.length}`;
  const description = `Page ${page} of the ${SITE_NAME} directory of projects built with or around Jev, from the most documented to the least.`;
  const url = `${SITE_URL}${listPath(page)}`;
  return {
    title: `${title} | ${SITE_NAME}`,
    description,
    alternates: { canonical: url },
    openGraph: { siteName: SITE_NAME, type: "website", url, title, description },
    twitter: { card: "summary_large_image", title, description },
  };
}

/** One page of the whole directory, in its default order. Searching and filtering happen on the homepage. */
export default async function ProjectListPage({ params }: PageProps<"/projects/page/[page]">) {
  const page = Number((await params).page);
  const projects = pages[page - 1];
  if (!projects) notFound();
  const first = (page - 1) * PAGE_SIZE + (featured ? 2 : 1);

  return (
    <main className="flex flex-1 flex-col">
      <GeometricField />
      <div className="px-6 py-12 sm:py-16">
        <div className="mx-auto flex max-w-6xl flex-col gap-8">
          <div className="flex flex-col gap-3">
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Jev projects, page {page}</h1>
            <p className="text-sm text-bp-secondary">
              Projects {first} to {first + projects.length - 1} of {getProjects().length}.{" "}
              {/* Not prefetched: the homepage brings the whole catalogue with it. */}
              <Link href="/" prefetch={false} className="font-semibold text-bp-accent underline underline-offset-4">
                Search and filter all projects
              </Link>
            </p>
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-4">
            {projects.map((project, index) => (
              <ProjectCard key={project.id} project={project} index={index} heading="h2" />
            ))}
          </div>
          <PageNav current={page} count={pages.length} />
        </div>
      </div>
    </main>
  );
}
