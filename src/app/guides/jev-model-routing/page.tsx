import Link from "next/link";
import type { Metadata } from "next";
import { GeometricField } from "@/components/GeometricField";
import examples from "@/data/examples.json";
import { routingDescription, routingPath, routingProjects, routingTitle } from "@/lib/routingGuide";
import { projectPath, SITE_NAME, SITE_URL } from "@/lib/site";
import runs from "../../../../public/guides/routing-decisions.json";

const url = SITE_URL + routingPath;
export const metadata: Metadata = {
  title: routingTitle,
  description: routingDescription,
  alternates: { canonical: url },
  openGraph: { type: "article", siteName: SITE_NAME, url, title: routingTitle, description: routingDescription },
  twitter: { card: "summary_large_image", title: routingTitle, description: routingDescription },
};

const link = "text-bp-accent underline underline-offset-4";
const heading = "text-xl font-semibold tracking-tight text-bp-ink";
const labels: Record<string, string> = { "claude-haiku-4-5-20251001": "Haiku", "claude-opus-5": "Opus", "gpt-5.6-luna": "Luna", "gpt-5.6-sol": "Sol" };
const replay = `// Run beside routing-decisions.json with Node.js
const rows = require("./routing-decisions.json")
for (const r of rows) {
  const keep = !r.choice || r.confidence < 0.30 ||
    (r.contextTokens > 20000 && r.choice !== r.current)
  console.log(r.prompt, keep ? r.current : r.choice)
}`;

export default function RoutingGuide() {
  const article = {
    "@context": "https://schema.org", "@type": "Article",
    headline: routingTitle, description: routingDescription, mainEntityOfPage: url,
    author: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
    image: url + "/opengraph-image",
  };
  return (
    <main className="flex flex-1 flex-col px-6 py-8 sm:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(article).replace(/</g, "\\u003c") }} />
      <GeometricField />
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <nav aria-label="Breadcrumb" className="flex flex-wrap gap-2 text-sm text-bp-secondary">
          <Link className={link} href="/" prefetch={false}>All projects</Link><span aria-hidden="true">/</span>
          <span aria-current="page">Model routing</span>
        </nav>
        <article className="flex min-w-0 flex-col gap-8 rounded-2xl border border-bp-hairline bg-bp-surface p-6 text-[15px] leading-relaxed text-bp-secondary sm:p-10">
          <header className="flex flex-col gap-3">
            <p className="font-bp-mono text-xs">Guide · By {SITE_NAME} · Checked <time dateTime="2026-12-29">29 December 2026</time></p>
            <h1 className="text-balance text-3xl font-semibold leading-tight tracking-tight text-bp-ink sm:text-4xl">{routingTitle}</h1>
            <p className="text-base">Use Jev to choose a model for each turn, then let a local rule decide whether to switch. A short request can hide a difficult bug. The two commands below are exactly the same length.</p>
          </header>
          <section aria-labelledby="decisions" className="flex flex-col gap-4">
            <h2 className={heading} id="decisions">Which requests earned a switch?</h2>
            <p>We gave Jev 1.13.0 the router’s four model options for each client. Every turn started on the strong tier with 500 context tokens. Both lists included the optional top tier, Fable or Astra, which the router leaves out by default. The figures beside the model names are the confidence scores returned by Jev.</p>
            <ol className="divide-y divide-bp-hairline rounded-lg border border-bp-hairline bg-bp-bg">
              {runs.filter((row) => row.client === "Claude").map(({ prompt }) => (
                <li key={prompt} className="flex flex-col gap-3 p-4">
                  <p className="font-bp-mono text-xs">{prompt.length} characters</p>
                  <p className="text-base font-semibold text-bp-ink">{prompt}</p>
                  <dl className="grid gap-3 sm:grid-cols-2">
                    {runs.filter((row) => row.prompt === prompt).map((r) => (
                      <div key={r.client}>
                        <dt className="text-xs">{r.client === "Claude" ? "Claude Code" : "Codex"}</dt>
                        <dd><span className="text-bp-ink">{labels[r.choice] ?? r.choice} · {r.confidence.toFixed(2)}</span>
                          {" → "}{r.finalTier === "haiku" ? "switch to fast" : "keep strong"}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ol>
            <p>A rule sending anything under 40 characters to the fast tier would send all three there. The router kept the stronger model for the race condition. For “Make it better.” the Claude choice scored 0.27, below the 0.30 downgrade threshold. Ask what needs improving before paying for another turn.</p>
          </section>
          <section aria-labelledby="policy" className="flex flex-col gap-3">
            <h2 className={heading} id="policy">Replay the decision before dispatch</h2>
            <ol className="list-decimal space-y-2 pl-5">
              <li>Record the current model, available IDs and estimated context size. Use the router’s automatic mode. An explicit model choice takes precedence.</li>
              <li>Ask Jev for a model from that list. Log its choice separately from the tier the policy accepts. The Codex picker can still show the router name.</li>
              <li>Keep the current model if Jev is unavailable. We replayed a missing answer for all six requests. All six stayed on the strong tier.</li>
              <li>Test a warm cache. Replaying both rename decisions at 20,001 context tokens prevented both downgrades. The router protects the existing cache above 20,000 tokens.</li>
            </ol>
            <p><a className={link} href="/guides/routing-decisions.json" download>Download the six recorded decisions (JSON)</a>. Save this snippet as <code>replay.cjs</code> beside the file and run <code>node replay.cjs</code>. It covers only these fast and strong choices, starting on strong.</p>
            <pre tabIndex={0} aria-label="Offline decision replay" className="overflow-x-auto whitespace-pre-wrap [overflow-wrap:anywhere] rounded-lg border border-bp-hairline bg-bp-bg p-4 font-bp-mono text-xs leading-relaxed text-bp-ink"><code>{replay}</code></pre>
            <p>The six routing calls used {runs.reduce((sum, row) => sum + row.inputTokens, 0).toLocaleString("en-US")} input tokens. We replayed the policy without dispatching coding jobs. To measure savings, run the same acceptance tests on a fixed strong model and on the routed path. Add routing, retries and any cache rebuild to the latter. A failed fast attempt followed by a strong retry can cost more than starting strong.</p>
          </section>
          <section aria-labelledby="projects" className="flex flex-col gap-4 border-t border-bp-hairline pt-6">
            <h2 id="projects" className={heading}>Four decisions an agent can make</h2>
            <p>These projects solve different parts of a workflow. We tested each separately. Only the first one chose the models above.</p>
            {routingProjects.map(({ id, name, task, detail }) => (
              <div className="flex flex-col gap-1" key={id}>
                <h3 className="font-semibold text-bp-ink">{task}</h3>
                <p>{detail}</p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  <a className={link} href={projectPath(id)} data-track="project_open" data-track-project={id}>{name} example</a>
                  <a className={link} href={examples[id].source} data-track="source" data-track-project={id}>{name} source</a>
                </div>
              </div>
            ))}
          </section>
        </article>
      </div>
    </main>
  );
}

