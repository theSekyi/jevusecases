// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { exportProblems, repeatedTitles, fileLimitProblem } from "../check-export";

const PNG = Buffer.from("89504e470d0a1a0a0000", "hex");
let out: string;

function write(path: string, content: string | Buffer) {
  mkdirSync(join(out, path, ".."), { recursive: true });
  writeFileSync(join(out, path), content);
}

beforeEach(() => {
  out = mkdtempSync(join(tmpdir(), "jev-export-"));
  write("index.html", "home");
  write("404.html", "missing");
  write("submit.html", "submit");
  write("privacy.html", "privacy");
  write("admin.html", "admin");
  write("p/alpha.html", "alpha");
  write("p/alpha/opengraph-image", PNG);
});
afterEach(() => rmSync(out, { recursive: true }));

test("an export with every project and image passes", () => {
  expect(exportProblems(out, ["alpha"])).toEqual([]);
});

test("a project that was not exported is named", () => {
  expect(exportProblems(out, ["alpha", "beta"])).toEqual(["p/beta.html is missing", "p/beta/opengraph-image is not a PNG"]);
});

test("a share image that is not an image is named", () => {
  write("p/alpha/opengraph-image", "Not found");
  expect(exportProblems(out, ["alpha"])).toEqual(["p/alpha/opengraph-image is not a PNG"]);
});

test("a page for a project that is no longer published is named", () => {
  write("p/removed.html", "removed");
  expect(exportProblems(out, ["alpha"])).toEqual(["p/removed.html is not a published project"]);
});

test("a share image left over from a removed project is named", () => {
  write("p/removed/opengraph-image", PNG);
  expect(exportProblems(out, ["alpha"])).toEqual(["p/removed is not a published project"]);
});

test("an empty catalogue never passes", () => {
  rmSync(join(out, "p"), { recursive: true });
  expect(exportProblems(out, [])).toEqual(["The catalogue is empty"]);
});

test("two project pages with one title are named, whatever the letter case", () => {
  write("p/alpha.html", "<title>Tool by @ann</title>");
  write("p/beta.html", "<title>tool by @ann</title>");
  write("p/gamma.html", "<title>Tool by @cat</title>");
  expect(repeatedTitles(out, ["alpha", "beta", "gamma"])).toEqual(['"tool by @ann": alpha, beta']);
});

test("an entry marked as a duplicate may share its main entry's title", () => {
  write("p/jev-cli-cfca9402.html", "<title>jev-cli</title>");
  write("p/nasrallah-al-jev-cli.html", "<title>jev-cli</title>");
  expect(repeatedTitles(out, ["jev-cli-cfca9402", "nasrallah-al-jev-cli"])).toEqual([]);
});

test("an export with more files than Cloudflare takes is refused before it is deployed", () => {
  write("extra/one.html", "x");
  write("extra/deeper/two.html", "x");
  expect(fileLimitProblem(join(out, "extra"), 1)).toBe("The export holds 2 files and Cloudflare takes 1, so the deploy would fail");
  expect(fileLimitProblem(join(out, "extra"), 2)).toBeNull();
});
