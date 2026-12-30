// @vitest-environment node
import { expect, test } from "vitest";
import { crawlProblems, type Answer } from "../crawl";

const SITE = "https://www.jevusecases.com";
const page = (canonical: string, ...links: string[]): Answer => ({
  status: 200, body: `<link rel="canonical" href="${SITE}${canonical}"/>${links.map((link) => `<a class="x" href="${link}">x</a>`).join("")}`,
});
const sitemap = (...paths: string[]): Answer => ({ status: 200, body: paths.map((path) => `<loc>${SITE}${path}</loc>`).join("") });
const missing: Answer = { status: 404, body: "" };

/** A two-page directory: "ann" is on the homepage, "ben" on the second page. */
function crawl(changes: Record<string, Answer> = {}) {
  const site: Record<string, Answer> = {
    "/": page("", "/p/ann", "/projects/page/2"),
    "/projects/page/2": page("/projects/page/2", "/", "/p/ben"),
    "/p/ann": page("/p/ann"),
    "/p/ben": page("/p/ben"),
    "/sitemap.xml": sitemap("/", "/projects/page/2", "/p/ann", "/p/ben"),
    ...changes,
  };
  return crawlProblems(async (path) => site[path] ?? missing, ["ann", "ben"]);
}

test("a directory whose links and sitemap agree has no problems", async () => {
  expect(await crawl()).toEqual([]);
});

test("a project page that is linked but missing is reported", async () => {
  expect(await crawl({ "/p/ben": missing })).toEqual(["/p/ben is linked but answers 404"]);
});

test("a project page that redirects, even to itself, is reported", async () => {
  expect(await crawl({ "/p/ben": { status: 307, location: "/p/ben", body: "" } })).toEqual(["/p/ben is linked but answers 307 to /p/ben"]);
});

test("a project nothing links to is reported, even when the sitemap has it", async () => {
  expect(await crawl({ "/projects/page/2": page("/projects/page/2", "/") })).toEqual([
    "1 projects are more than two links from the homepage: ben",
    "the sitemap lists https://www.jevusecases.com/p/ben, which it should not",
  ]);
});

test("a page that names another address, or asks not to be indexed, is reported", async () => {
  const hidden = page("/p/ann");
  expect(await crawl({ "/p/ben": page(""), "/p/ann": { ...hidden, body: `<meta name="robots" content="noindex"/>${hidden.body}` } })).toEqual([
    "/p/ann asks not to be indexed",
    "/p/ben names https://www.jevusecases.com as its address, expected https://www.jevusecases.com/p/ben",
  ]);
});

test("a page the sitemap leaves out is reported", async () => {
  expect(await crawl({ "/sitemap.xml": sitemap("/", "/projects/page/2", "/p/ann") })).toEqual(["the sitemap leaves out https://www.jevusecases.com/p/ben"]);
});

test.each(["/guides/jev-model-routing", "/benchmarks/command-failures"])("%s must be reachable, self-canonical and listed just once", async (guide) => {
  const site = {
    "/": page("", "/p/ann", "/projects/page/2", guide),
    [guide]: page(guide, "/p/ann"),
    "/sitemap.xml": sitemap("/", "/projects/page/2", "/p/ann", "/p/ben", guide),
  };
  expect(await crawl(site)).toEqual([]);
  expect(await crawl({ ...site, [guide]: missing })).toContain(`${guide} is linked but answers 404`);
  expect(await crawl({ ...site, [guide]: page("") })).toContain(`${guide} names ${SITE} as its address, expected ${SITE}${guide}`);
  expect(await crawl({ ...site, "/": page("", "/p/ann", "/projects/page/2") })).toContain(`the sitemap lists ${SITE}${guide}, which it should not`);
});
