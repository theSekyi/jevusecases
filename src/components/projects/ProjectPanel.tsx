"use client";

import { useEffect, useRef } from "react";
import { exampleIds } from "@/lib/exampleIds";
import { projectPath } from "@/lib/site";
import { projectTitle } from "@/lib/projectIdentity";
import type { Project } from "@/lib/projects";
import { ProjectDetail } from "./ProjectDetail";
import { VerdictBadge } from "./VerdictBadge";

export function ProjectPanel({ project, onClose }: { project: Project; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  // A drag that starts inside the panel (selecting the install command) and ends on the backdrop is not a click on it.
  const pressStartedOnBackdrop = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // The address is the project's own while it is open, so the tab and the history entry carry its name too.
    const previousTitle = document.title;
    document.title = `${projectTitle(project)} | Jev use case`;
    return () => {
      document.body.style.overflow = previousOverflow;
      document.title = previousTitle;
    };
  }, [project]);

  const verdict = project.replaces?.verdict;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="panel-title"
      onClose={onClose}
      onMouseDown={(event) => {
        pressStartedOnBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && pressStartedOnBackdrop.current) onClose();
      }}
      className="bp-panel m-0 ml-auto h-dvh max-h-none w-full max-w-xl overflow-y-auto border-l border-bp-hairline bg-bp-surface p-0 text-bp-ink backdrop:bg-black/70"
    >
      <div className="flex min-h-full flex-col gap-8 p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-bp-mono text-xs text-bp-secondary">{project.category}</span>
            {verdict && <VerdictBadge verdict={verdict} />}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="-mr-2 -mt-2 rounded-md px-3 py-1.5 text-sm text-bp-secondary transition-colors hover:text-bp-ink"
          >
            Close <span className="font-bp-mono text-xs text-bp-muted">Esc</span>
          </button>
        </div>

        <ProjectDetail project={project} titleId="panel-title" />
        {/* Its own kind, because opening this panel has already counted as opening the project.
            It keeps the referrer, so the visit is not mistaken for a direct arrival. */}
        {exampleIds.some((id) => id === project.id) && (
          <a href={projectPath(project.id) + "#worked-example"} target="_blank" rel="noopener"
            data-track="worked_example" data-track-project={project.id}
            className="text-sm font-semibold text-bp-accent underline underline-offset-4">
            Read the worked example (new tab)
          </a>
        )}
      </div>
    </dialog>
  );
}
