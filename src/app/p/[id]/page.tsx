import { exampleFor, WorkedExample } from "@/components/projects/WorkedExample";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GeometricField } from "@/components/GeometricField";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { ProjectDetail } from "@/components/projects/ProjectDetail";
import { RepositoryFacts } from "@/components/projects/RepositoryFacts";
import { VerdictBadge } from "@/components/projects/VerdictBadge";
import githubFacts from "@/data/github-facts.json";
import { repositoryKey } from "@/lib/duplicateProjects";
import type { GithubFacts } from "@/lib/githubFacts";
import { breadcrumbJsonLd, projectMetadata } from "@/lib/projectIdentity";
import { getProjects } from "@/lib/projects";
import { relatedProjectFinder } from "@/lib/relatedProjects";

export const dynamicParams = false;

const projects = new Map(getProjects().map((project) => [project.id, project]));
const factsByRepository = githubFacts as Record<string, GithubFacts | undefined>;
const findRelated = relatedProjectFinder(getProjects());

export function generateStaticParams() {
  return [...projects.keys()].map((id) => ({ id }));
}

export async function generateMetadata({ params }: PageProps<"/p/[id]">): Promise<Metadata> {
  const project = projects.get((await params).id);
  return project ? projectMetadata(project, exampleFor(project.id)?.description) : {};
}

/** One project's own page. It carries that project and its related ones only, never the whole catalogue. */
export default async function ProjectPage({ params }: PageProps<"/p/[id]">) {
  const project = projects.get((await params).id);
  if (!project) notFound();
  const related = findRelated(project);
  const facts = factsByRepository[repositoryKey(project.github) ?? ""];
  const verdict = project.replaces?.verdict;

  return (
    <main className="flex flex-1 flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: breadcrumbJsonLd(project) }} />
      <GeometricField />
      <div className="px-6 py-8 sm:py-12">
        <div className="mx-auto flex max-w-6xl flex-col gap-6">
          <nav aria-label="Breadcrumb">
            <ol className="flex flex-wrap items-center gap-2 text-sm text-bp-secondary">
              <li>
                {/* Not prefetched: the homepage brings the whole catalogue with it. */}
                <Link href="/" prefetch={false} className="font-semibold text-bp-accent underline underline-offset-4">All projects</Link>
              </li>
              <li aria-hidden="true">/</li>
              <li aria-current="page" className="min-w-0 [overflow-wrap:anywhere]">{project.project}</li>
            </ol>
          </nav>

          <article aria-labelledby="project-title" className="flex max-w-3xl flex-col gap-8 rounded-2xl border border-bp-hairline bg-bp-surface p-6 sm:p-10">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-bp-mono text-xs text-bp-secondary">{project.category}</span>
              {verdict && <VerdictBadge verdict={verdict} />}
            </div>
            <ProjectDetail project={project} titleId="project-title" ownPage />
            <WorkedExample id={project.id} />
            {facts && <RepositoryFacts facts={facts} />}
          </article>

          {related.length > 0 && (
            <section aria-labelledby="related-heading" className="flex flex-col gap-4 pt-6">
              <h2 id="related-heading" className="text-xl font-semibold tracking-tight">Related projects</h2>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-4">
                {related.map((entry, index) => (
                  <ProjectCard key={entry.id} project={entry} index={index} />
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
