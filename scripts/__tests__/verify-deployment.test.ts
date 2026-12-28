// @vitest-environment node
import { expect, test } from "vitest";
import { pageProblems, productionChecks, uploadedVersion, versionProblems } from "../verify-deployment";

const ACCESS = "https://yellow-rain-d3b4.cloudflareaccess.com/cdn-cgi/access/login/www.jevusecases.com?kid=1";

/** A stand-in for the public site: answers each address the way production does, unless one is overridden. */
function site(overrides: Record<string, () => Response> = {}) {
  const page = () => new Response("<html>build-2</html>");
  const redirect = (status: number, location: string) => () => new Response(null, { status, headers: { location } });
  const answers: Record<string, () => Response> = {
    "https://www.jevusecases.com/": page,
    "https://www.jevusecases.com/p/jevnql-0c3246ad": page,
    "https://www.jevusecases.com/submit": page,
    "https://www.jevusecases.com/privacy": page,
    "https://www.jevusecases.com/p/does-not-exist": () => new Response("<h1>This page doesn&#x27;t exist</h1>", { status: 404 }),
    "https://www.jevusecases.com/admin": redirect(302, ACCESS),
    "https://jevusecases.com/privacy?ref=check": redirect(308, "https://www.jevusecases.com/privacy?ref=check"),
    ...overrides,
  };
  return (async (url: string) => answers[url]()) as unknown as typeof fetch;
}

test("the uploaded version is the last deploy in Wrangler's output", () => {
  const output = '{"type":"wrangler-session","version":1}\n{"type":"deploy","version":1,"version_id":"new"}\n';
  expect(uploadedVersion(output)).toBe("new");
});

test("output without a deploy is an error", () => {
  expect(() => uploadedVersion('{"type":"wrangler-session"}\n')).toThrow("Wrangler reported no deployed version");
});

test("the uploaded version serving all traffic from this commit passes", () => {
  expect(versionProblems({ versions: [{ version_id: "new", percentage: 100 }] }, "new", "abc", "abc")).toEqual([]);
});

test("an older version of the same commit is not mistaken for the upload", () => {
  expect(versionProblems({ versions: [{ version_id: "old", percentage: 100 }] }, "new", "abc", "abc")).toEqual([
    "Active version is old, but new was uploaded",
  ]);
});

test("a version from another commit is reported", () => {
  expect(versionProblems({ versions: [{ version_id: "new", percentage: 100 }] }, "new", "other", "abc")).toEqual([
    'Active version was deployed from "other", not abc',
  ]);
});

test("a healthy site has no problems", async () => {
  expect(await pageProblems(productionChecks("build-2"), site())).toEqual([]);
});

test("a page left over from an earlier build is reported", async () => {
  const stale = site({ "https://www.jevusecases.com/submit": () => new Response("<html>build-1</html>") });
  expect(await pageProblems(productionChecks("build-2"), stale)).toEqual([
    "https://www.jevusecases.com/submit does not contain build-2",
  ]);
});

test("a bare domain that redirects to itself is reported", async () => {
  const looping = site({
    "https://jevusecases.com/privacy?ref=check": () =>
      new Response(null, { status: 308, headers: { location: "https://jevusecases.com/privacy?ref=check" } }),
  });
  expect(await pageProblems(productionChecks("build-2"), looping)).toEqual([
    "https://jevusecases.com/privacy?ref=check redirects to https://jevusecases.com/privacy?ref=check, expected https://www.jevusecases.com/privacy?ref=check",
  ]);
});

test("a redirect that changes the referral tag is reported", async () => {
  const corrupted = site({
    "https://jevusecases.com/privacy?ref=check": () =>
      new Response(null, { status: 308, headers: { location: "https://www.jevusecases.com/privacy?ref=checkWRONG" } }),
  });
  expect(await pageProblems(productionChecks("build-2"), corrupted)).toEqual([
    "https://jevusecases.com/privacy?ref=check redirects to https://www.jevusecases.com/privacy?ref=checkWRONG, expected https://www.jevusecases.com/privacy?ref=check",
  ]);
});

test("an admin page that no longer goes to Cloudflare Access is reported", async () => {
  const open = site({ "https://www.jevusecases.com/admin": () => new Response("<html>build-2</html>") });
  expect(await pageProblems(productionChecks("build-2"), open)).toEqual([
    "https://www.jevusecases.com/admin answered 200, expected 302",
  ]);
});

test("an empty missing page is reported", async () => {
  const empty = site({ "https://www.jevusecases.com/p/does-not-exist": () => new Response(null, { status: 404 }) });
  expect(await pageProblems(productionChecks("build-2"), empty)).toEqual([
    "https://www.jevusecases.com/p/does-not-exist does not contain This page doesn&#x27;t exist",
  ]);
});
