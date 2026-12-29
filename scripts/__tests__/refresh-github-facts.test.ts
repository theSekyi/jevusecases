// @vitest-environment node
import { expect, test } from "vitest";
import { lookUp, nextFacts, type Repository } from "../refresh-github-facts";

const tool: Repository = {
  nameWithOwner: "Ann/Tool", visibility: "PUBLIC", isArchived: false, isEmpty: false, stargazerCount: 12,
  licenseInfo: { spdxId: "MIT", name: "MIT License" }, primaryLanguage: { name: "Rust" },
  defaultBranchRef: { target: { committedDate: "2026-09-20T09:02:53Z" } },
};
const known = { checked: "2026-11-01", repository: "Ann/Tool", license: "MIT", language: "Rust", lastCommit: "2026-09-20", stars: 9, archived: false };

test("a repository's facts carry the day they were checked", () => {
  expect(nextFacts(undefined, tool, "2026-12-28")).toEqual({
    checked: "2026-12-28", repository: "Ann/Tool", license: "MIT", language: "Rust", lastCommit: "2026-09-20", stars: 12, archived: false,
  });
});

test("an empty repository without a licence says so with nulls, not guesses", () => {
  const empty = { ...tool, isEmpty: true, licenseInfo: null, primaryLanguage: null, defaultBranchRef: null };
  expect(nextFacts(undefined, empty, "2026-12-28")).toMatchObject({ license: null, language: null, lastCommit: null });
});

test("a licence file GitHub can't identify is Other", () => {
  const custom = { ...tool, licenseInfo: { spdxId: "NOASSERTION", name: "Other" } };
  expect(nextFacts(undefined, custom, "2026-12-28")).toMatchObject({ license: "Other" });
});

test("a repository that is gone is marked missing, and an unclear answer keeps the last facts and their date", () => {
  expect(nextFacts(known, null, "2026-12-28")).toEqual({ checked: "2026-12-28", missing: true });
  expect(nextFacts(known, undefined, "2026-12-28")).toEqual(known);
  expect(nextFacts(undefined, undefined, "2026-12-28")).toBeUndefined();
});

test("one answer tells found, gone and unclear repositories apart", async () => {
  const github = (async () => Response.json({
    data: { r0: tool, r1: null, r2: null },
    errors: [{ type: "NOT_FOUND", path: ["r1"] }, { type: "INTERNAL", path: ["r2"] }],
  })) as unknown as typeof fetch;
  const keys = ["https://github.com/ann/tool", "https://github.com/ann/gone", "https://github.com/ann/broken"];
  expect(await lookUp(keys, "token", github)).toEqual([tool, null, undefined]);
});

test("a rate limit makes every answer unclear, so nothing is marked missing", async () => {
  const limited = (async () => new Response("slow down", { status: 403 })) as unknown as typeof fetch;
  expect(await lookUp(["https://github.com/ann/tool"], "token", limited)).toEqual([undefined]);
});

test("a repository only the token's owner can open is treated as gone, and nothing about it is kept", () => {
  expect(nextFacts(known, { ...tool, visibility: "PRIVATE" }, "2026-12-28")).toEqual({ checked: "2026-12-28", missing: true });
  expect(nextFacts(known, { ...tool, visibility: "INTERNAL" }, "2026-12-28")).toEqual({ checked: "2026-12-28", missing: true });
});

test("an error in one field makes the whole repository unclear", async () => {
  const partial = (async () => Response.json({
    data: { r0: { ...tool, licenseInfo: null } }, errors: [{ type: "INTERNAL", path: ["r0", "licenseInfo"] }],
  })) as unknown as typeof fetch;
  expect(await lookUp(["https://github.com/ann/tool"], "token", partial)).toEqual([undefined]);
});

test("a lost connection or a broken answer makes that batch unclear instead of stopping the refresh", async () => {
  const offline = (async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch;
  const garbled = (async () => new Response("<html>")) as unknown as typeof fetch;
  expect(await lookUp(["https://github.com/ann/tool"], "token", offline)).toEqual([undefined]);
  expect(await lookUp(["https://github.com/ann/tool"], "token", garbled)).toEqual([undefined]);
});
