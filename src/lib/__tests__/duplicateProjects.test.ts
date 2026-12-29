import { expect, test } from "vitest";
import { mainEntry, repositoryKey, sourceKey } from "../duplicateProjects";
import { getProjects } from "../projects";

test("no repository has two entries that both claim to be the main one", () => {
  // A failure names the entries: decide which is the main one and add the other to DUPLICATE_OF.
  const mainEntries = new Map<string, string[]>();
  for (const { id, github } of getProjects()) {
    const key = sourceKey(github);
    if (key && mainEntry(id) === id) mainEntries.set(key, [...(mainEntries.get(key) ?? []), id]);
  }
  expect([...mainEntries.values()].filter((ids) => ids.length > 1)).toEqual([]);
});

test("a duplicate points to an entry that is published and is not itself a duplicate", () => {
  const ids = new Set(getProjects().map((project) => project.id));
  expect(ids.has(mainEntry("nasrallah-al-jev-cli"))).toBe(true);
  expect(mainEntry(mainEntry("nasrallah-al-jev-cli"))).toBe("jev-cli-cfca9402");
});

test("a repository's address is compared without case, .git or a last slash", () => {
  expect(repositoryKey("https://github.com/Ann/Tool.git")).toBe("https://github.com/ann/tool");
  expect(repositoryKey("https://github.com/ann/tool/")).toBe("https://github.com/ann/tool");
  expect(repositoryKey("https://github.com/ann/tool#readme")).toBe("https://github.com/ann/tool");
  expect(repositoryKey("https://github.com/ann/tool?tab=readme-ov-file")).toBe("https://github.com/ann/tool");
  expect(repositoryKey(null)).toBeNull();
});

test("two folders of one repository are different projects in the same repository", () => {
  const first = "https://github.com/ann/examples/tree/main/first";
  const second = "https://github.com/ann/examples/tree/main/second";
  expect(sourceKey(first)).not.toBe(sourceKey(second));
  expect(repositoryKey(first)).toBe(repositoryKey(second));
});
