import { expect, test } from "vitest";
import { relatedProjectFinder } from "../relatedProjects";
import { makeProject } from "./fixtures";

const invoice = makeProject({ id: "invoice", project: "Billsort", description: "Sorts scanned invoices by supplier.", category: "apps / personal tools", github: "https://github.com/ann/billsort" });
const receipts = makeProject({ id: "receipts", project: "Tally", description: "Matches scanned invoices to receipts.", category: "apps / personal tools", github: "https://github.com/ben/tally" });
const chess = makeProject({ id: "chess", project: "Rook", description: "Plays blitz chess openings.", category: "games / interactive", github: "https://github.com/cat/rook" });

test("projects that share unusual words are related, and others are not", () => {
  const related = relatedProjectFinder([invoice, receipts, chess]);
  expect(related(invoice).map((project) => project.id)).toEqual(["receipts"]);
  expect(related(chess)).toEqual([]);
});

test("another entry for the same repository is not offered", () => {
  const copy = { ...invoice, id: "invoice-copy", github: "https://github.com/Ann/Billsort.git" };
  expect(relatedProjectFinder([invoice, copy, receipts])(invoice).map((project) => project.id)).toEqual(["receipts"]);
});

test("at most six are offered, in an order that does not depend on the input's", () => {
  const many = ["a", "b", "c", "d", "e", "f", "g", "h"].map((id) => makeProject({ ...receipts, id, github: `https://github.com/${id}/tally` }));
  expect(relatedProjectFinder([invoice, ...many])(invoice).map((project) => project.id)).toEqual(["a", "b", "c", "d", "e", "f"]);
  expect(relatedProjectFinder([...many.reverse(), invoice])(invoice).map((project) => project.id)).toEqual(["a", "b", "c", "d", "e", "f"]);
});

test("two entries for one repository are offered once", () => {
  const twin = { ...receipts, id: "receipts-twin" };
  expect(relatedProjectFinder([invoice, receipts, twin])(invoice).map((project) => project.id)).toEqual(["receipts"]);
});
