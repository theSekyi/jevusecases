import { expect, test } from "vitest";
import { repositoryDetails } from "../githubFacts";

test("known facts read as plain words", () => {
  expect(repositoryDetails({ checked: "2026-12-28", repository: "a/b", license: "MIT", language: "Rust", lastCommit: "2026-09-20", stars: 1234, archived: true })).toEqual([
    { label: "Licence", value: "MIT" },
    { label: "Main language", value: "Rust" },
    { label: "Last commit", value: "20 September 2026" },
    { label: "Stars", value: "1,234" },
    { label: "Status", value: "Archived by its owner" },
  ]);
});

test("unknown facts say so", () => {
  expect(repositoryDetails({ checked: "2026-12-28", repository: "a/b", license: null, language: null, lastCommit: null, stars: 0, archived: false })).toEqual([
    { label: "Licence", value: "None found" },
    { label: "Main language", value: "Unknown" },
    { label: "Last commit", value: "No commits" },
    { label: "Stars", value: "0" },
  ]);
});

test("a repository that is gone is not described", () => {
  expect(repositoryDetails({ checked: "2026-12-28", missing: true })).toEqual([
    { label: "Repository", value: "Not found on GitHub. It may be private, renamed or deleted." },
  ]);
});
