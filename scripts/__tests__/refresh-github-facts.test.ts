// @vitest-environment node
import { expect, test } from "vitest";
import { lookUp, nextFacts, refreshFacts, staleFacts, type Lookup, type Repository } from "../refresh-github-facts";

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

test("a rate limit reported inside a successful answer also makes every repository unclear", async () => {
  const limited = (async () => Response.json({ errors: [{ type: "RATE_LIMITED", message: "API rate limit exceeded" }] })) as unknown as typeof fetch;
  expect(await lookUp(["https://github.com/ann/tool"], "token", limited)).toEqual([undefined]);
});

/** 51 repositories, one more than fits in a batch, each known since 1 November with 9 stars. */
const keys = Array.from({ length: 51 }, (_, index) => `https://github.com/ann/tool${index}`);
const everyKnown = Object.fromEntries(keys.map((key) => [key, known]));

test("a rate limit part of the way keeps the last batch's facts and date, and updates the rest", async () => {
  const answers: Lookup[][] = [Array(50).fill(tool), [undefined]];
  const { facts, counts } = await refreshFacts(keys, everyKnown, "2026-12-28", async () => answers.shift()!);

  expect(facts["https://github.com/ann/tool0"]).toMatchObject({ checked: "2026-12-28", stars: 12 });
  expect(facts["https://github.com/ann/tool50"]).toMatchObject({ checked: "2026-11-01", stars: 9 });
  expect(counts).toEqual({ found: 50, moved: 50, missing: 0, unclear: 1 });
  expect(staleFacts(facts, "2026-12-28")).toEqual(["https://github.com/ann/tool50"]);
});

test("when GitHub answers nothing, every fact stays exactly as it was", async () => {
  const { facts, counts } = await refreshFacts(keys, everyKnown, "2026-12-28", async (batch) => batch.map(() => undefined));
  expect(facts).toEqual(everyKnown);
  expect(counts.unclear).toBe(51);
});

test("a repository that left the catalogue is dropped, and a new one without an answer is not invented", async () => {
  const { facts } = await refreshFacts(["https://github.com/ann/new"], { "https://github.com/ann/old": known }, "2026-12-28", async () => [undefined]);
  expect(facts).toEqual({});
});

test("a repository that comes back replaces its missing record", async () => {
  const gone = { "https://github.com/ann/tool": { checked: "2026-11-01", missing: true as const } };
  const { facts } = await refreshFacts(["https://github.com/ann/tool"], gone, "2026-12-28", async () => [tool]);
  expect(facts["https://github.com/ann/tool"]).toMatchObject({ checked: "2026-12-28", license: "MIT", stars: 12 });
});
