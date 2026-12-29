import { expect, test } from "vitest";
import { render, screen, within } from "@testing-library/react";
import ProjectPage from "../p/[id]/page";
import ProjectListPage from "../projects/page/[page]/page";

const project = async (id: string) => render(await ProjectPage({ params: Promise.resolve({ id }), searchParams: Promise.resolve({}) }));

test("a project's page shows the project itself, not the gallery", async () => {
  await project("jevnql-0c3246ad");

  expect(screen.getAllByRole("heading", { level: 1 }).map((heading) => heading.textContent)).toEqual(["JevNQL"]);
  expect(screen.getByRole("heading", { level: 2, name: "How it uses Jev" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "github.com/Adityakhalkar/JevNQL" })).toHaveAttribute("data-track", "source");
  expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
});

test("the page leads back to all projects, and on to related ones by their own pages", async () => {
  await project("jevnql-0c3246ad");

  expect(within(screen.getByRole("navigation", { name: "Breadcrumb" })).getByRole("link", { name: "All projects" })).toHaveAttribute("href", "/");
  const related = within(screen.getByRole("region", { name: "Related projects" })).getAllByRole("link");
  expect(related.length).toBeGreaterThanOrEqual(1);
  expect(related.length).toBeLessThanOrEqual(6);
  expect(related.map((link) => link.getAttribute("href"))).not.toContain("/p/jevnql-0c3246ad");
});

test("an unknown project has no page", async () => {
  await expect(project("does-not-exist")).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
});

test("a list page names its place and links straight to projects", async () => {
  render(await ProjectListPage({ params: Promise.resolve({ page: "2" }), searchParams: Promise.resolve({}) }));

  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Jev projects, page 2");
  expect(screen.getByText(/^Projects 50 to 97 of/)).toBeInTheDocument();
  expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(48);
  expect(screen.getByRole("link", { name: "Previous" })).toHaveAttribute("href", "/");
  expect(screen.getByRole("link", { name: "Next" })).toHaveAttribute("href", "/projects/page/3");
});

test("a project with a repository shows what GitHub said about it, and when", async () => {
  await project("jevnql-0c3246ad");

  const repository = screen.getByRole("region", { name: "The repository" });
  expect(within(repository).getByText("Licence")).toBeInTheDocument();
  expect(within(repository).getByText("MIT")).toBeInTheDocument();
  expect(within(repository).getByText(/^Checked on GitHub on \d+ \w+ \d{4}\.$/)).toBeInTheDocument();
});

test("a project without a repository makes no claim about one", async () => {
  await project("michaellee04-5k-requests");

  expect(screen.queryByRole("region", { name: "The repository" })).not.toBeInTheDocument();
});

test("a project's own text doesn't contradict the licence GitHub reports", async () => {
  await project("jevnql-0c3246ad");

  expect(screen.queryByText(/no licen[sc]e/i)).not.toBeInTheDocument();
});
