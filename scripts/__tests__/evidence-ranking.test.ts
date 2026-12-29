// @vitest-environment node
import { expect, test } from "vitest";
import { makeProject } from "../../src/lib/__tests__/fixtures";
import { rankBySupport, type Review } from "../evidence-ranking";

const claim = { latency_ms: 300, task: "sort a ticket" };
const review = (support: Review["support"], checked = "2026-12-01"): Review => ({ support, source: "test", checked });
const ranked = (ids: string[], reviews: Record<string, Review>) =>
  rankBySupport(ids.map((id) => makeProject({ id, project: id, benchmark: claim })), reviews, "2026-12-28").map((project) => project.id);

test("the same claim ranks by how well it is supported", () => {
  expect(ranked(["a", "b", "c", "d"], { a: review("unsupported"), b: review("single-run"), c: review("documented"), d: review("independent") })).toEqual(["d", "c", "b", "a"]);
});

test("a claim nobody has reviewed ranks with the unsupported ones", () => {
  expect(ranked(["a", "b"], { b: review("single-run") })).toEqual(["b", "a"]);
});

test("many unsupported claims never beat one documented measurement", () => {
  const loud = makeProject({
    id: "a-loud", project: "a loud", benchmark: { ...claim, comparison: "100x better", cost_usd: 0.01 },
    replaces: { tool: "everything", verdict: "YES", notes: "says the author" },
  });
  const careful = makeProject({ id: "careful", project: "careful", benchmark: claim });
  expect(rankBySupport([loud, careful], { careful: review("documented") }, "2026-12-28").map((project) => project.id)).toEqual(["careful", "a-loud"]);
});

test("support read more than a year ago counts for less", () => {
  expect(ranked(["old", "recent"], { old: review("documented", "2025-06-01"), recent: review("documented") })).toEqual(["recent", "old"]);
});

test("equal support is settled by name, whatever order the projects arrive in", () => {
  const reviews = { a: review("documented"), b: review("documented") };
  expect(ranked(["b", "a"], reviews)).toEqual(["a", "b"]);
  expect(ranked(["a", "b"], reviews)).toEqual(["a", "b"]);
});

test("a review of a project that claims nothing adds nothing", () => {
  const quiet = makeProject({ id: "z-quiet", project: "z quiet", benchmark: null });
  const single = makeProject({ id: "a", project: "a", benchmark: claim });
  expect(rankBySupport([quiet, single], { "z-quiet": review("independent"), a: review("single-run") }, "2026-12-28").map((project) => project.id)).toEqual(["a", "z-quiet"]);
});

test("a recipe never lifts an unsupported claim over a supported one, however old the support", () => {
  const unsupported = makeProject({ id: "a", project: "a", benchmark: claim, recipe: { type: "npm package" } });
  const supported = makeProject({ id: "b", project: "b", benchmark: claim, recipe: null });
  expect(rankBySupport([unsupported, supported], { b: review("single-run", "2025-06-01") }, "2026-12-28").map((project) => project.id)).toEqual(["b", "a"]);
});
