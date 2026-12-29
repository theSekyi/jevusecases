import { expect, test } from "vitest";
import { breadcrumbJsonLd, projectMetadata, projectTitle } from "../projectIdentity";
import { makeProject } from "./fixtures";

test("a title says who made the project: the X handle, then the repository's owner", () => {
  const repo = "https://github.com/ann-dev/tool";
  expect(projectTitle(makeProject({ project: "Tool", author: "@ann", github: repo }))).toBe("Tool by @ann");
  expect(projectTitle(makeProject({ project: "Tool", author: null, github: repo }))).toBe("Tool by ann-dev");
  expect(projectTitle(makeProject({ project: "Tool", author: null, github: null }))).toBe("Tool");
});

test("a project page names itself at its own address", () => {
  const project = makeProject({ id: "tool", project: "Tool", description: "Does one thing.", author: "@ann" });
  expect(projectMetadata(project)).toEqual({
    title: "Tool by @ann | Jev use case",
    description: "Does one thing.",
    alternates: { canonical: "https://www.jevusecases.com/p/tool" },
    openGraph: { siteName: "jevusecases", type: "website", url: "https://www.jevusecases.com/p/tool", title: "Tool by @ann", description: "Does one thing." },
    twitter: { card: "summary_large_image", title: "Tool by @ann", description: "Does one thing." },
  });
});

test("a project's name cannot close the structured data's script tag", () => {
  const json = breadcrumbJsonLd(makeProject({ id: "x", project: "</script><b>" }));
  expect(json).not.toContain("<");
  expect(JSON.parse(json).itemListElement[1]).toEqual({
    "@type": "ListItem", position: 2, name: "</script><b>", item: "https://www.jevusecases.com/p/x",
  });
});

test("a project entered twice sends search engines to its main entry", () => {
  const metadata = projectMetadata(makeProject({ id: "nasrallah-al-jev-cli" }));
  expect(metadata.alternates).toEqual({ canonical: "https://www.jevusecases.com/p/jev-cli-cfca9402" });
});
