import { longDate } from "@/lib/longDate";
import { installCommand, projectFacts } from "@/lib/projectFacts";
import { sourceLink } from "@/lib/projectLinks";
import type { Project } from "@/lib/projects";
import { projectUrl } from "@/lib/site";
import { CopyButton } from "./CopyButton";
import { FactList } from "./FactList";

/** An X compose link with the project's page attached, so the post shows its preview card. */
function postOnXHref(project: Project): string {
  const text = project.author ? `${project.project} by ${project.author}, built with Jev` : `${project.project}, built with Jev`;
  const params = new URLSearchParams({ text, url: projectUrl(project.id, "x-share") });
  return `https://x.com/intent/post?${params}`;
}

const linkClass = "[overflow-wrap:anywhere] text-bp-ink underline decoration-bp-muted underline-offset-4 transition-colors hover:text-bp-accent";

/**
 * Everything the site knows about one project. The panel over the gallery and the project's own page both show it,
 * so they can't drift apart. On its own page the project's name is the page's main heading.
 */
export function ProjectDetail({ project, titleId, ownPage = false }: { project: Project; titleId: string; ownPage?: boolean }) {
  const Title = ownPage ? "h1" : "h2";
  const Heading = ownPage ? "h2" : "h3";
  const facts = projectFacts(project);
  const install = installCommand(project);
  const source = sourceLink(project);
  // A recipe somewhere inside the repository, such as an open pull request, needs its own link.
  const recipeHref = project.github && project.recipe?.link?.startsWith(`${project.github}/`) ? project.recipe.link : null;

  return (
    <>
    <div className="flex flex-col gap-3">
      <Title id={titleId} className="text-balance text-3xl [overflow-wrap:anywhere] font-semibold leading-tight tracking-tight">
        {project.project}
      </Title>
      <p className="text-base leading-relaxed text-bp-secondary">{project.description}</p>
      <p className="font-bp-mono text-xs text-bp-muted">
        {project.author && (
          <>
            <a
              href={`https://x.com/${project.author.slice(1)}`}
              target="_blank"
              rel="noopener noreferrer"
              data-track="author"
              data-track-project={project.id}
              className={linkClass}
            >
              {project.author}
            </a>
            {" · "}
          </>
        )}
        added {longDate(project.date_found)}
      </p>
    </div>

    {facts.length > 0 && (
      <section aria-labelledby="project-evidence" className="flex flex-col gap-3">
        <Heading id="project-evidence" className="text-sm font-semibold">
          The evidence
        </Heading>
        <FactList facts={facts} showDetail />
      </section>
    )}

    {project.how_used_jev && (
      <section aria-labelledby="project-how" className="flex flex-col gap-3">
        <Heading id="project-how" className="text-sm font-semibold">
          How it uses Jev
        </Heading>
        <p className="text-[15px] leading-relaxed text-bp-secondary">{project.how_used_jev}</p>
      </section>
    )}

    {(install || project.recipe) && (
      <section aria-labelledby="project-recipe" className="flex flex-col gap-3">
        <Heading id="project-recipe" className="text-sm font-semibold">
          Try it
        </Heading>
        {project.recipe && (
          <p className="text-sm text-bp-secondary">
            {recipeHref ? (
              <a href={recipeHref} target="_blank" rel="noopener noreferrer" data-track="source" data-track-project={project.id} className={linkClass}>
                {project.recipe.type}
              </a>
            ) : (
              project.recipe.type
            )}
          </p>
        )}
        {install && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-bp-hairline bg-bp-bg p-3">
            {/* A long command scrolls sideways, so the keyboard must be able to reach it. */}
            <code tabIndex={0} className="min-w-0 overflow-x-auto whitespace-nowrap font-bp-mono text-sm">{install}</code>
            <CopyButton text={install} label="install command" track={{ kind: "copy_install", project: project.id }} />
          </div>
        )}
      </section>
    )}

    {(source || project.source_tweet) && (
      <section aria-labelledby="project-links" className="flex flex-col gap-3">
        <Heading id="project-links" className="text-sm font-semibold">
          Links
        </Heading>
        <ul className="flex flex-col gap-2 text-sm">
          {source && (
            <li>
              <a
                href={source.href}
                target="_blank"
                rel="noopener noreferrer"
                data-track="source"
                data-track-project={project.id}
                className={linkClass}
              >
                {source.label}
              </a>
            </li>
          )}
          {project.source_tweet && (
            <li>
              <a
                href={project.source_tweet}
                target="_blank"
                rel="noopener noreferrer"
                data-track="tweet"
                data-track-project={project.id}
                className={linkClass}
              >
                Where it was announced
              </a>
            </li>
          )}
        </ul>
      </section>
    )}

    <section aria-labelledby="project-share" className="flex flex-col gap-3">
      <Heading id="project-share" className="text-sm font-semibold">
        Share
      </Heading>
      <div className="flex flex-wrap items-center gap-3">
        <a
          href={postOnXHref(project)}
          target="_blank"
          rel="noopener noreferrer"
          data-track="share_x"
          data-track-project={project.id}
          className="rounded-md border border-bp-accent px-3 py-1.5 font-bp-mono text-xs text-bp-accent transition-colors hover:bg-bp-accent hover:text-bp-bg"
        >
          Post on X
        </a>
        <CopyButton text={projectUrl(project.id)} label="link" track={{ kind: "copy_link", project: project.id }} />
      </div>
    </section>
    </>
  );
}
