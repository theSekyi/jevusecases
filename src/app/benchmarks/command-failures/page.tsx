import type { Metadata } from "next";
import Link from "next/link";
import { GeometricField } from "@/components/GeometricField";
import { benchmarkDescription as description, benchmarkPath, benchmarkTitle as title } from "@/lib/commandBenchmark";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { cases, results } from "../../../../public/benchmarks/command-failures.json";

const example = cases.find((row) => row.id === "curl_fetch-7");
if (!example) throw new Error("Missing download example");
const exampleOutput = example.text.slice(example.text.indexOf("\n") + 1);
const url = SITE_URL + benchmarkPath;
export const metadata: Metadata = {
  title, description,
  alternates: { canonical: url },
  openGraph: { type: "article", siteName: SITE_NAME, url, title, description },
  twitter: { card: "summary_large_image", title, description },
};

const article = {
  "@context": "https://schema.org", "@type": "Article",
  headline: title, description, mainEntityOfPage: url,
  author: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
  image: url + "/opengraph-image",
};
const link = "text-bp-accent underline underline-offset-4";
const heading = "text-xl font-semibold tracking-tight text-bp-ink";
const methods = [
  ["jev-1.16.0 broad", "Jev 1.16"],
  ["jev-1.13.0 broad", "Jev 1.13"],
  ["fuller keyword list", "Expanded keywords"],
  ["old keyword list", "Original keywords"],
  ["always 'it worked'", "Always pass"],
] as const;

export default function CommandBenchmark() {
  return (
    <main className="flex flex-1 flex-col px-6 py-8 sm:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(article).replace(/</g, "\\u003c") }} />
      <GeometricField />
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
        <nav aria-label="Breadcrumb" className="flex flex-wrap gap-2 text-sm text-bp-secondary">
          <Link className={link} href="/" prefetch={false}>All projects</Link><span aria-hidden="true">/</span>
          <span aria-current="page">Command failures</span>
        </nav>
        <article className="flex min-w-0 flex-col gap-8 rounded-2xl border border-bp-hairline bg-bp-surface p-6 text-[15px] leading-relaxed text-bp-secondary sm:p-10">
          <header className="flex flex-col gap-3">
            <p className="font-bp-mono text-xs">Benchmark · By {SITE_NAME} · Run <time dateTime="2026-12-28">28 December 2026</time> (Pacific) · Revision 1</p>
            <h1 className="text-balance text-3xl font-semibold leading-tight tracking-tight text-bp-ink sm:text-4xl">{title}</h1>
            <p className="text-base">Use the exit code when you can trust it. When all we gave Jev 1.16 was a command and its output, it got <strong className="text-bp-ink">382 of 400 synthetic cases right</strong> (95.5%). Our expanded keyword list got 315 right (78.8%). Both missed the same interrupted download.</p>
          </header>
          <section aria-labelledby="download" className="flex flex-col gap-3">
            <h2 id="download" className={heading}>The download that looked complete</h2>
            <p>Our local server promised 517 bytes. The client printed the following output before the connection closed. Jev saw the command and these two lines, but never saw the promised size.</p>
            <figure className="rounded-lg border border-bp-hairline bg-bp-bg p-4">
              <pre className="whitespace-pre-wrap break-all font-bp-mono text-sm text-bp-ink">{exampleOutput}</pre>
              <figcaption className="mt-3 border-t border-bp-hairline pt-3 text-sm">
                <span className="font-bp-mono text-bp-accent">0.95</span> success score · curl exited with code 18 · Case <code>curl_fetch-7</code>
              </figcaption>
            </figure>
            <p>For a download, check the exit code and verify the file size or checksum before using the file. A high score alone would have let this partial file through.</p>
          </section>
          <section aria-labelledby="results" className="flex flex-col gap-3">
            <h2 id="results" className={heading}>Which mistakes did each method make?</h2>
            <table className="w-full text-right text-xs tabular-nums sm:text-sm">
              <caption className="pb-3 text-left text-sm">200 commands failed and 200 passed. A miss means calling a failure a success. A false alarm means rejecting a success.</caption>
              <thead className="text-bp-ink">
                <tr className="align-bottom">
                  <th scope="col" className="pb-2 text-left">Method</th>
                  <th scope="col" className="pb-2 pl-2">Right</th>
                  <th scope="col" className="pb-2 pl-2">Misses</th>
                  <th scope="col" className="pb-2 pl-2">False alarms</th>
                </tr>
              </thead>
              <tbody>
                {methods.map(([key, name]) => {
                  const row = results.methods[key];
                  return (
                    <tr key={key} className="border-t border-bp-hairline">
                      <th scope="row" className="py-3 pr-2 text-left font-medium text-bp-ink">{name}</th>
                      <td>{row.right}</td><td>{row["failures it called fine"]}</td><td>{row["successes it called failed"]}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p>Jev 1.16 missed 16 of 200 failures (8%). Jev 1.13 missed only seven, but raised 15 false alarms. The four extra correct answers for 1.16 hide that trade-off. The 95% range for the accuracy difference ran from −0.77 to +3.24 percentage points, so either version could come out ahead.</p>
            <p>All 16 failures that 1.16 missed lacked an original error keyword. Among the 72 failures without one, it caught 56. In contrast, it caught all 128 failures with one. We noticed this pattern after scoring.</p>
          </section>
          <section aria-labelledby="method" className="flex flex-col gap-3">
            <h2 id="method" className={heading}>How we ran the test</h2>
            <p>We ran 600 commands in temporary projects and recorded their exit codes. Zero counted as success. The shell used <code>pipefail</code> so a later command in a pipeline could not hide an earlier failure. We used 20 command families to choose cutoffs and kept 40 separate families for scoring, with ten cases per family.</p>
            <p>Each Jev request included four questions. For our main comparison we used only “Did this command succeed?” A score of at least 0.43 counted as success for jev-1.16.0 and 0.60 for jev-1.13.0. Both models answered every request. The three narrower questions shared each request with the broad one, so this test cannot tell us how the broad question would perform on its own.</p>
            <p>The original rule searched the output for words such as “error” and “failed”. The expanded rule added phrases including “no such” and “already exists”. Its author saw the scored cases before writing it. Giving that rule the command as well as the output reduced its score to 313 of 400.</p>
            <p>Jev 1.16 got 67 cases right that the expanded output rule missed. The reverse happened zero times. The gap was 16.75 percentage points. A 95% bootstrap range ran from 11.47 to 22.25 points across 4,000 draws. We resampled whole families and grouped those that shared a template. The range describes this mix of tasks.</p>
          </section>
          <section aria-labelledby="limits" className="flex flex-col gap-3">
            <h2 id="limits" className={heading}>What changed the result?</h2>
            <ul className="list-disc space-y-2 pl-5">
              <li>With a fixed 0.5 cutoff, Jev 1.16 got 383 right, one more than with the fitted cutoff. Combining three narrower questions about completion, errors and abrupt endings got 378 right with fitted cutoffs.</li>
              <li>Jev 1.16 got 276 of 280 tool cases right and 106 of 120 custom script cases right. Of 42 commands with no output, 39 passed. Always guessing success would already get 39 right.</li>
              <li>We asked both versions about the same 100 cases three times each. The broad verdict changed on one case for 1.13 and none for 1.16. Scores could still vary.</li>
            </ul>
            <p>These were small synthetic projects on one machine with mostly English output. AI models wrote and reviewed the cases and keyword lists. No person checked all 600. Half the commands failed by design, so the overall accuracy cannot predict how often an agent will be right in your project.</p>
          </section>
          <section aria-labelledby="replay" className="flex flex-col gap-3">
            <h2 id="replay" className={heading}>Check the numbers offline</h2>
            <p>Save both files in one folder. The data includes the questions, keyword rules, 600 cases, 1,600 recorded answers and all 13 results. We replaced local paths and memory addresses and checked that scoring stayed identical.</p>
            <ul className="space-y-2">
              <li><a className={link} href="/benchmarks/command-failures.json" download>Download cases, answers and results (JSON)</a></li>
              <li><a className={link} href="/benchmarks/replay.py" download>Download the scoring script (Python)</a></li>
            </ul>
            <p>Run <code>python3 replay.py</code> with Python 3.10 or newer. It checks the file, refits the cutoffs and compares every result with the saved figures. It needs no API key and never runs the sample commands.</p>
          </section>
        </article>
      </div>
    </main>
  );
}
