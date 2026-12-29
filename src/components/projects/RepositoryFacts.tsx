import { repositoryDetails, type GithubFacts } from "@/lib/githubFacts";
import { longDate } from "@/lib/longDate";

/** What GitHub said about a project's repository, with the day it was asked. */
export function RepositoryFacts({ facts }: { facts: GithubFacts }) {
  return (
    <section aria-labelledby="repository-heading" className="flex flex-col gap-3">
      <h2 id="repository-heading" className="text-sm font-semibold">
        The repository
      </h2>
      <dl className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,10rem),1fr))] gap-4 rounded-xl border border-bp-hairline bg-bp-bg p-4">
        {repositoryDetails(facts).map(({ label, value }) => (
          <div key={label} className="flex min-w-0 flex-col gap-1">
            <dt className="text-xs text-bp-secondary">{label}</dt>
            <dd className="font-bp-mono text-sm text-bp-ink [overflow-wrap:anywhere]">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-bp-muted">Checked on GitHub on {longDate(facts.checked)}.</p>
    </section>
  );
}
