import { describe, expect, test } from "vitest";
import { MAX_NAMED_ROWS, MIN_SOURCE_VISITORS } from "../sourceRules";
import { sourceName, summarizeSources, type SourceCounts } from "../sourceSummary";
import { DIRECT_SOURCE, INTERNAL_SOURCE } from "../visitorRules";

const MIN = MIN_SOURCE_VISITORS;
const from = (referrerHost: string | null, visitors: number, ref: string | null = null): SourceCounts => ({ ref, referrerHost, visitors });
const labels = (counts: SourceCounts[]) => summarizeSources(counts).rows.map((row) => row.label);

describe("sourceName", () => {
  test("gives well-known sites the name people use, whichever address the click came through", () => {
    const cases: [string, string][] = [
      ["t.co", "X"],
      ["x.com", "X"],
      ["www.x.com", "X"],
      ["twitter.com", "X"],
      ["www.twitter.com", "X"],
      ["mobile.twitter.com", "X"],
      ["lnkd.in", "LinkedIn"],
      ["www.linkedin.com", "LinkedIn"],
      ["news.ycombinator.com", "Hacker News"],
      ["old.reddit.com", "Reddit"],
      ["out.reddit.com", "Reddit"],
      ["l.facebook.com", "Facebook"],
      ["gist.github.com", "GitHub"],
      ["github.com", "GitHub"],
      ["l.instagram.com", "Instagram"],
      ["app.slack.com", "Slack"],
      ["www.producthunt.com", "Product Hunt"],
      ["bsky.app", "Bluesky"],
    ];
    for (const [host, name] of cases) expect(sourceName(host), host).toBe(name);
  });

  test("names Android apps by their package, since they send it as the referrer", () => {
    expect(sourceName("com.google.android.gm")).toBe("Gmail");
    expect(sourceName("com.twitter.android")).toBe("X");
    expect(sourceName("com.linkedin.android")).toBe("LinkedIn");
    expect(sourceName("com.google.android.googlequicksearchbox")).toBe("Google");
  });

  test("knows every country's Google search, but not its other services", () => {
    for (const host of ["google.com", "www.google.com", "www.google.co.uk", "google.de", "www.google.com.au"]) {
      expect(sourceName(host), host).toBe("Google");
    }
    expect(sourceName("mail.google.com")).toBe("mail.google.com");
    expect(sourceName("sites.google.com")).toBe("sites.google.com");
    expect(sourceName("google.xyz")).toBe("google.xyz");
  });

  test("doesn't mistake lookalikes for the real thing", () => {
    for (const host of ["notgoogle.com", "google.com.evil.example", "fakex.com", "mygithub.com", "x.com.evil.example", "evilt.co", "t.co.evil.example"]) {
      expect(sourceName(host), host).toBe(host);
    }
  });

  test("shows any other site by its hostname without www, in lower case", () => {
    expect(sourceName("www.Example-Blog.com")).toBe("example-blog.com");
    expect(sourceName("blog.example.org")).toBe("blog.example.org");
  });
});

describe("summarizeSources", () => {
  test("ranks sources by visitors, merging addresses that are the same site", () => {
    const summary = summarizeSources([from("t.co", 4), from("x.com", 3), from("news.ycombinator.com", 9), from("www.google.com", 5)]);

    expect(summary.rows).toEqual([
      { kind: "site", label: "Hacker News", visitors: 9 },
      { kind: "site", label: "X", visitors: 7 },
      { kind: "site", label: "Google", visitors: 5 },
    ]);
    expect(summary.visitors).toBe(21);
  });

  test("leaves out clicks inside the site, and rows from before arrivals were tracked", () => {
    const summary = summarizeSources([from(INTERNAL_SOURCE, 500), from(null, 800), from("t.co", 4)]);

    expect(summary.rows).toEqual([{ kind: "site", label: "X", visitors: 4 }]);
    expect(summary.visitors).toBe(4);
  });

  test("counts visits with no referrer as direct or unknown, and never folds it away however small", () => {
    const summary = summarizeSources([from(DIRECT_SOURCE, 1), from("t.co", MIN + 6)]);

    expect(summary.rows).toContainEqual({ kind: "direct", label: "Direct or unknown", visitors: 1 });
  });

  test("names a tagged link by its tag, with the site the clicks came through when that site sent enough", () => {
    const summary = summarizeSources([
      from("t.co", MIN + 2, "launch-post"),
      from("x.com", 2, "launch-post"),
      from(DIRECT_SOURCE, 1, "launch-post"),
      from("news.ycombinator.com", MIN + 3),
    ]);

    expect(summary.rows).toEqual([
      { kind: "tag", label: "launch-post", via: "X", visitors: MIN + 5 },
      { kind: "site", label: "Hacker News", visitors: MIN + 3 },
    ]);
  });

  test("a tag never names a small site: three visitors from three blogs is a tag with no 'via'", () => {
    const summary = summarizeSources([from("a.example", 1, "launch"), from("b.example", 1, "launch"), from("c.example", 1, "launch")]);

    expect(summary.rows).toEqual([{ kind: "tag", label: "launch", via: null, visitors: 3 }]);
    expect(JSON.stringify(summary)).not.toMatch(/a\.example|b\.example|c\.example/);
  });

  test("a tag on a link with no referrer has no site behind it", () => {
    expect(summarizeSources([from(DIRECT_SOURCE, MIN + 1, "newsletter")]).rows).toEqual([
      { kind: "tag", label: "newsletter", via: null, visitors: MIN + 1 },
    ]);
  });

  test("a tagged direct visit is the tag, not a second direct row", () => {
    const summary = summarizeSources([from(DIRECT_SOURCE, MIN + 1, "newsletter"), from(DIRECT_SOURCE, 5)]);

    expect(summary.rows.map((row) => row.kind).sort()).toEqual(["direct", "tag"]);
  });

  test("folds sources below the minimum into 'Other sites and tags', never naming them", () => {
    const summary = summarizeSources([
      from("news.ycombinator.com", MIN + 17),
      from("tiny-blog.example", 1),
      from("another-blog.example", MIN - 1),
      from("t.co", MIN),
    ]);

    expect(summary.rows).toEqual([
      { kind: "site", label: "Hacker News", visitors: MIN + 17 },
      { kind: "site", label: "X", visitors: MIN },
      { kind: "other", label: "Other sites and tags", visitors: MIN },
    ]);
    expect(JSON.stringify(summary)).not.toContain("tiny-blog");
    expect(JSON.stringify(summary)).not.toContain("another-blog");
  });

  test("a stray visitor can't swallow a real source: the other row stands alone, however small", () => {
    const summary = summarizeSources([from("news.ycombinator.com", 200), from("tiny.example", 1)]);

    expect(summary.rows).toEqual([
      { kind: "site", label: "Hacker News", visitors: 200 },
      { kind: "other", label: "Other sites and tags", visitors: 1 },
    ]);
  });

  test("a small tag folds into Other and is never named", () => {
    const summary = summarizeSources([from("t.co", MIN + 6), from("t.co", 1, "one-off-dm")]);

    expect(JSON.stringify(summary)).not.toContain("one-off-dm");
    expect(summary.rows).toEqual([
      { kind: "site", label: "X", visitors: MIN + 6 },
      { kind: "other", label: "Other sites and tags", visitors: 1 },
    ]);
  });

  test("many tags that are each too small can't be used to list them all: they all fold into one row", () => {
    const spam = Array.from({ length: 50 }, (_, index) => from(DIRECT_SOURCE, 1, `spam-${index}`));

    const summary = summarizeSources(spam);

    expect(summary.rows).toEqual([{ kind: "other", label: "Other sites and tags", visitors: 50 }]);
  });

  test("shows no more than the row limit of named sources, and folds the rest", () => {
    const many = Array.from({ length: MAX_NAMED_ROWS + 5 }, (_, index) => from(`site-${String(index).padStart(2, "0")}.example`, MIN + 20 - index));

    const summary = summarizeSources(many);

    expect(summary.rows.filter((row) => row.kind === "site")).toHaveLength(MAX_NAMED_ROWS);
    expect(summary.rows.at(-1)).toMatchObject({ kind: "other" });
    expect(summary.visitors).toBe(many.reduce((sum, row) => sum + row.visitors, 0));
  });

  test("when everything is small it is all one Other row equal to the total", () => {
    const summary = summarizeSources([from("a.example", 1), from("b.example", 1)]);

    expect(summary.rows).toEqual([{ kind: "other", label: "Other sites and tags", visitors: 2 }]);
    expect(summary.visitors).toBe(2);
  });

  test("ignores rows with no visitors, and an empty list gives an empty summary", () => {
    expect(summarizeSources([from("t.co", 0)])).toEqual({ visitors: 0, rows: [] });
    expect(summarizeSources([])).toEqual({ visitors: 0, rows: [] });
  });

  test("lists the same order every time when counts tie, whether they are sites or tags", () => {
    expect(labels([from("b.example", MIN), from("a.example", MIN), from("c.example", MIN)])).toEqual(["a.example", "b.example", "c.example"]);
    expect(labels([from(DIRECT_SOURCE, MIN, "b-tag"), from(DIRECT_SOURCE, MIN, "a-tag")])).toEqual(["a-tag", "b-tag"]);
  });

  test("a tag and a site with the same name stay separate rows", () => {
    const summary = summarizeSources([from("t.co", MIN + 1), from(DIRECT_SOURCE, MIN + 1, "X")]);

    expect(summary.rows.map((row) => [row.kind, row.label])).toEqual([["site", "X"], ["tag", "X"]]);
  });
});

