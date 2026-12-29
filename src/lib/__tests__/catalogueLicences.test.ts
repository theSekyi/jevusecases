import { expect, test } from "vitest";
import githubFacts from "@/data/github-facts.json";
import { repositoryKey } from "../duplicateProjects";
import type { GithubFacts } from "../githubFacts";
import { getProjects } from "../projects";
import reviewed from "./reviewedRepositories.json";

const facts = githubFacts as Record<string, GithubFacts | undefined>;
const projects = getProjects().map((project) => ({
  id: project.id,
  repository: repositoryKey(project.github) ?? "",
  callsItselfOpenSource: /open[- ]source/i.test([project.recipe?.type, project.description, project.how_used_jev].join(" ")),
}));

test("no project is called open source when GitHub found no licence for it", () => {
  // Public code without a licence may be read but not reused. Label it "source code, no licence file found".
  const mislabelled = projects.filter(({ repository, callsItselfOpenSource }) => {
    const known = facts[repository];
    return callsItselfOpenSource && known && !known.missing && known.license === null;
  });
  expect(mislabelled.map((project) => project.id)).toEqual([]);
});

test("no project is called open source when its licence was read and restricts use", () => {
  // GitHub reports these licences only as "Other". If one has changed, read it again and update reviewedRepositories.json.
  const mislabelled = projects.filter((project) => project.callsItselfOpenSource && reviewed.restricted.includes(project.repository));
  expect(mislabelled.map((project) => project.id)).toEqual([]);
});

test("no project links to a repository GitHub says is gone", () => {
  // Remove the project, or only its link when the project itself still works somewhere else.
  const gone = projects.filter(({ repository }) => facts[repository]?.missing);
  expect(gone.map((project) => project.id)).toEqual([]);
});

test("no project links to a repository that a review found unavailable", () => {
  // If one is public again, take it out of reviewedRepositories.json.
  const gone = projects.filter(({ repository }) => reviewed.unavailable.includes(repository));
  expect(gone.map((project) => project.id)).toEqual([]);
});
