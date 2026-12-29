import { expect, test } from "vitest";
import githubFacts from "@/data/github-facts.json";
import { repositoryKey } from "../duplicateProjects";
import type { GithubFacts } from "../githubFacts";
import { getProjects } from "../projects";

const facts = githubFacts as Record<string, GithubFacts | undefined>;

test("no project is called open source when GitHub found no licence for it", () => {
  // Public code without a licence may be read but not reused. Label it "source code, no licence file found".
  const mislabelled = getProjects().filter((project) => {
    const known = facts[repositoryKey(project.github) ?? ""];
    return project.recipe?.type.includes("open-source") && known && !known.missing && known.license === null;
  });
  expect(mislabelled.map((project) => project.id)).toEqual([]);
});

test("no project links to a repository GitHub says is gone", () => {
  // Remove the project, or only its link when the project itself still works somewhere else.
  const gone = getProjects().filter((project) => facts[repositoryKey(project.github) ?? ""]?.missing);
  expect(gone.map((project) => project.id)).toEqual([]);
});
