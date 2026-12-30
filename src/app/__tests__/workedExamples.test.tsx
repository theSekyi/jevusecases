import { expect, test } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { ProjectPanel } from "@/components/projects/ProjectPanel";
import { exampleFor, WorkedExample } from "@/components/projects/WorkedExample";
import examples from "@/data/examples.json";
import { mainEntry } from "@/lib/duplicateProjects";
import { exampleIds } from "@/lib/exampleIds";
import { getProjects } from "@/lib/projects";
import { routingPath, routingProjects, routingTitle } from "@/lib/routingGuide";
import { projectPath, projectUrl, SITE_URL } from "@/lib/site";
import runs from "../../../public/guides/routing-decisions.json";
import RoutingGuide, { metadata } from "../guides/jev-model-routing/page";
import { generateMetadata } from "../p/[id]/page";
import sitemap from "../sitemap";

const projects = getProjects();
const ROUTING_IDS = ["gargpratyush-jev-router", "godsboy-jev-agent-skill-router", "billionsbobby-jevrouter", "jkudish-jev-mcp"];

test("every example belongs to a published canonical project and cites its own pinned repository", async () => {
  expect(Object.keys(examples).sort()).toEqual([...exampleIds].sort());
  expect(new Set(exampleIds).size).toBe(20);
  const urls = sitemap().map((row) => row.url);
  for (const id of exampleIds) {
    const project = projects.find((p) => p.id === id);
    expect(project?.github).toBeTruthy();
    expect(mainEntry(id)).toBe(id);
    expect(urls.filter((url) => url === projectUrl(id))).toHaveLength(1);
    const example = examples[id];
    expect(example.source.startsWith(project!.github + "/blob/")).toBe(true);
    expect(example.source).toMatch(/\/blob\/[0-9a-f]{40}\//);
    const meta = await generateMetadata({ params: Promise.resolve({ id }), searchParams: Promise.resolve({}) });
    expect(meta.description).toBe(example.description);
    expect(meta.openGraph?.description).toBe(example.description);
    expect(meta.alternates?.canonical).toBe(projectUrl(id));
    const view = render(<WorkedExample id={id} />);
    const area = within(screen.getByRole("region", { name: example.title }));
    expect(area.getByText(example.setup)).toBeVisible();
    expect(area.getByText(example.result)).toBeVisible();
    expect(area.getByText(example.limit)).toBeVisible();
    const source = area.getByRole("link", { name: "Source at tested revision" });
    expect(source).toHaveAttribute("href", example.source);
    expect(source).toHaveAttribute("data-track-project", id);
    expect(!!view.container.querySelector(`a[href="${routingPath}"]`)).toBe(ROUTING_IDS.includes(id));
    view.unmount();
  }
});

test("other projects do not show an empty example section or change their descriptions", async () => {
  const project = projects.find((p) => !exampleFor(p.id))!;
  expect(render(<WorkedExample id={project.id} />).container).toBeEmptyDOMElement();
  const meta = await generateMetadata({ params: Promise.resolve({ id: project.id }), searchParams: Promise.resolve({}) });
  expect(meta.description).toBe(project.description);
  expect(exampleFor("constructor")).toBeUndefined();
});

test("gallery readers can reach the worked example without losing their place", () => {
  const project = projects.find((p) => p.id === exampleIds[0])!;
  render(<ProjectPanel project={project} onClose={() => {}} />);
  const link = screen.getByRole("link", { name: /Read the worked example/ });
  expect(link).toHaveAttribute("href", projectPath(project.id) + "#worked-example");
  expect(link).toHaveAttribute("target", "_blank");
  // Without a referrer the visit would be recorded as a direct arrival.
  expect(link).toHaveAttribute("rel", "noopener");
  // Opening the panel already counted as opening the project, so this is counted as its own kind.
  expect(link).toHaveAttribute("data-track", "worked_example");
  expect(link).toHaveAttribute("data-track-project", project.id);
});

test("the guide has a single canonical URL and connects four distinct decisions to their sources", () => {
  const view = render(<RoutingGuide />);
  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(routingTitle);
  expect(metadata.alternates?.canonical).toBe(SITE_URL + routingPath);
  expect(sitemap().filter((row) => row.url === SITE_URL + routingPath)).toHaveLength(1);
  expect(JSON.parse(view.container.querySelector("script")!.textContent!).headline).toBe(routingTitle);
  expect(routingProjects.map((entry) => entry.id)).toEqual(ROUTING_IDS);
  for (const { id, name } of routingProjects) {
    expect(screen.getByRole("link", { name: name + " example" })).toHaveAttribute("href", projectPath(id));
    expect(screen.getByRole("link", { name: name + " source" })).toHaveAttribute("href", examples[id].source);
  }
  expect(screen.getByRole("link", { name: /Download/ })).toHaveAttribute("href", "/guides/routing-decisions.json");
});

test("the recorded choices reproduce two switches, two strong decisions and two ambiguous prompts", () => {
  expect(runs).toHaveLength(6);
  expect(runs.reduce((sum, row) => sum + row.inputTokens, 0)).toBe(6493);
  for (const client of ["Claude", "Codex"]) {
    const rows = runs.filter((row) => row.client === client);
    expect(rows.map((r) => r.prompt.length)).toEqual([36, 36, 15]);
    expect(rows.map((r) => r.finalTier)).toEqual(["haiku", "opus", "opus"]);
    for (const row of rows) {
      expect(row.candidates).toContain(row.choice);
      expect(row.candidates).toContain(row.current);
      const keep = row.confidence < 0.30 || row.choice === row.current;
      expect(keep).toBe(row.finalTier === "opus");
    }
  }
});


test("a link to another project's example counts as opening that project", () => {
  render(<WorkedExample id="tamaratran-jev-pruner" />);
  const link = screen.getByRole("link", { name: "Compare compacting a conversation after the run" });
  expect(link).toHaveAttribute("href", "/p/tamaratran-fast-jev-compaction");
  expect(link).toHaveAttribute("data-track", "project_open");
  expect(link).toHaveAttribute("data-track-project", "tamaratran-fast-jev-compaction");
});

test("a project whose code waits in a pull request links to that pull request", () => {
  render(<ProjectPanel project={projects.find((p) => p.id === "sora-33-jev-mail-sorter")!} onClose={() => {}} />);
  expect(screen.getByRole("link", { name: "source code in an open pull request" })).toHaveAttribute("href", "https://github.com/sora-33/jev-mail-sorter/pull/1");
});
