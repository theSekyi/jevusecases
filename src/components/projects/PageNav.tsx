import { listPath } from "@/lib/projectPages";

const linkClass = "inline-flex h-10 min-w-10 items-center justify-center rounded-lg px-2 transition-colors hover:bg-bp-raised hover:text-bp-accent";

/** Ordinary links to every page of the directory, so readers without scripts, and search engines, can reach all of it. */
export function PageNav({ current, count }: { current: number; count: number }) {
  if (count < 2) return null;
  return (
    <nav aria-label="Project pages" className="flex flex-wrap items-center justify-center gap-1 font-bp-mono text-xs text-bp-secondary">
      {current > 1 && <a href={listPath(current - 1)} className={linkClass}>Previous</a>}
      {Array.from({ length: count }, (_, index) => index + 1).map((page) =>
        page === current ? (
          <span key={page} aria-current="page" className="inline-flex h-10 min-w-10 items-center justify-center rounded-lg border border-bp-muted px-2 text-bp-ink">
            <span className="sr-only">Page </span>{page}
          </span>
        ) : (
          <a key={page} href={listPath(page)} aria-label={`Page ${page}`} className={linkClass}>{page}</a>
        ),
      )}
      {current < count && <a href={listPath(current + 1)} className={linkClass}>Next</a>}
    </nav>
  );
}
