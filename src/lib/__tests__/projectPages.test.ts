import { expect, test } from "vitest";
import { listPath, projectPages } from "../projectPages";
import { getProjects } from "../projects";
import { guard, makeProject } from "./fixtures";

/** Projects with no evidence, so none of them is featured. */
const plain = (count: number) => Array.from({ length: count }, (_, i) => makeProject({ id: `p${String(i).padStart(3, "0")}`, project: "Same name" }));
const sizes = (count: number) => projectPages(plain(count)).pages.map((page) => page.length);

test("pages hold 48 projects, and the last holds what is left", () => {
  expect(sizes(0)).toEqual([0]);
  expect(sizes(1)).toEqual([1]);
  expect(sizes(48)).toEqual([48]);
  expect(sizes(49)).toEqual([48, 1]);
  expect(sizes(97)).toEqual([48, 48, 1]);
});

test("a featured project takes no place in the pages", () => {
  const { featured, pages } = projectPages([...plain(48), guard]);
  expect(featured?.id).toBe("guard");
  expect(pages.map((page) => page.length)).toEqual([48]);
});

test("projects with the same name and date keep one order, whatever order they arrive in", () => {
  const forwards = projectPages(plain(3)).pages[0].map((project) => project.id);
  const backwards = projectPages(plain(3).reverse()).pages[0].map((project) => project.id);
  expect(forwards).toEqual(["p000", "p001", "p002"]);
  expect(backwards).toEqual(["p000", "p001", "p002"]);
});

test("the featured project and the pages hold every real project exactly once", () => {
  const { featured, pages } = projectPages(getProjects());
  const listed = [featured!, ...pages.flat()].map((project) => project.id);
  expect(new Set(listed).size).toBe(listed.length);
  expect(listed.sort()).toEqual(getProjects().map((project) => project.id).sort());
});

test("page one is the homepage", () => {
  expect(listPath(1)).toBe("/");
  expect(listPath(2)).toBe("/projects/page/2");
});
