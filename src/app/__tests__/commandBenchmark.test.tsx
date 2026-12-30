import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { benchmarkPath, benchmarkTitle } from "@/lib/commandBenchmark";
import { SITE_URL } from "@/lib/site";
import data from "../../../public/benchmarks/command-failures.json";
import Benchmark, { metadata } from "../benchmarks/command-failures/page";
import sitemap from "../sitemap";

test("the benchmark has one indexable URL and two explicit offline downloads", () => {
  const { container } = render(<Benchmark />);
  const url = SITE_URL + benchmarkPath;
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(benchmarkTitle);
  expect(metadata.alternates?.canonical).toBe(url);
  expect(sitemap().filter((row) => row.url === url)).toHaveLength(1);
  expect(JSON.parse(container.querySelector('script[type="application/ld+json"]')!.textContent!))
    .toMatchObject({ headline: benchmarkTitle, mainEntityOfPage: url, image: url + "/opengraph-image" });
  expect([...container.querySelectorAll("a[download]")].map(a => a.getAttribute("href")))
    .toEqual(["/benchmarks/command-failures.json", "/benchmarks/replay.py"]);
  const digest = createHash("sha256").update(readFileSync("public/benchmarks/command-failures.json")).digest("hex");
  expect(readFileSync("public/benchmarks/replay.py", "utf8")).toContain('DIGEST = "' + digest + '"');
});

test("the worked example is a real scored miss and preserves the output verbatim", () => {
  const { container } = render(<Benchmark />);
  const example = data.cases.find(c => c.id === "curl_fetch-7")!;
  expect(example.code).toBe(18);
  expect(data.results["tuning families"]).not.toContain(example.family);
  expect(container.querySelector("pre")!.textContent).toBe(example.text.split("\n").slice(1).join("\n"));
  expect(data.answers.find(a => a.model === "jev-1.16.0" && a.id === example.id && a.round === 0)?.p.broad).toBe(0.95);
});

test("the public evidence reproduces the paired result without tuning cases or retries", () => {
  const scored = data.cases.filter(c => !data.results["tuning families"].includes(c.family));
  const answers = new Map(data.answers.filter(a => a.round === 0 && a.model === "jev-1.16.0").map(a => [a.id, a.p.broad]));
  expect(new Set(data.cases.map(c => c.id)).size).toBe(600);
  expect(data.answers).toHaveLength(1600);
  expect(scored).toHaveLength(400);
  expect(scored.filter(c => c.code !== 0)).toHaveLength(200);
  const expanded = new RegExp(data.keywordPatterns.expanded, "i");
  const totals = { both: 0, model: 0, keywords: 0, neither: 0, missed: 0, alarms: 0 };
  for (const row of scored) {
    const failed = row.code !== 0;
    expect(row.failed).toBe(failed);
    const score = answers.get(row.id);
    expect(score).toBeDefined();
    const modelRight = (score! < 0.43) === failed;
    const keywordRight = expanded.test(row.text.slice(row.text.indexOf("\n") + 1)) === failed;
    totals[modelRight ? keywordRight ? "both" : "model" : keywordRight ? "keywords" : "neither"]++;
    if (!modelRight) totals[failed ? "missed" : "alarms"]++;
  }
  expect(totals).toEqual({ both: 315, model: 67, keywords: 0, neither: 18, missed: 16, alarms: 2 });
});
