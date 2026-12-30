import { benchmarkPath } from "../src/lib/commandBenchmark.ts";
import { routingPath } from "../src/lib/routingGuide.ts";
import { mainEntry } from "../src/lib/duplicateProjects.ts";

const SITE = "https://www.jevusecases.com";

export interface Answer {
  status: number;
  location?: string | null;
  body: string;
}

function linksIn(html: string): string[] {
  const withoutScripts = html.replace(/<script[\s\S]*?<\/script>/g, "");
  return [...withoutScripts.matchAll(/<a\s[^>]*?href="(\/[^"#?]*)"/g)].map((match) => match[1]);
}

/**
 * Follows ordinary links from the homepage for two steps, as a crawler without scripts would, and lists everything
 * that would keep a project out of a search engine. It never starts from the sitemap, which could hide a missing
 * link, and compares the two at the end.
 */
export async function crawlProblems(get: (path: string) => Promise<Answer>, ids: string[]): Promise<string[]> {
  const problems: string[] = [];

  async function visit(path: string): Promise<string[]> {
    const { status, location, body } = await get(path);
    if (status !== 200) {
      problems.push(`${path} is linked but answers ${status}${location ? ` to ${location}` : ""}`);
      return [];
    }
    if (/<meta name="robots"[^>]*noindex/.test(body)) problems.push(`${path} asks not to be indexed`);
    const canonical = /<link rel="canonical" href="([^"]*)"/.exec(body)?.[1];
    const expected = path === "/" ? SITE : `${SITE}${path.startsWith("/p/") ? `/p/${mainEntry(path.slice(3))}` : path}`;
    if (canonical !== expected) problems.push(`${path} names ${canonical} as its address, expected ${expected}`);
    return linksIn(body);
  }

  const reached = new Set(["/", ...(await visit("/"))]);
  const lists = [...reached].filter((path) => path.startsWith("/projects/page/"));
  for (const list of lists) for (const link of await visit(list)) reached.add(link);

  const articles = [routingPath, benchmarkPath].filter((path) => reached.has(path));
  for (const article of articles) await visit(article);

  const unreached = ids.filter((id) => !reached.has(`/p/${id}`));
  if (unreached.length) problems.push(`${unreached.length} projects are more than two links from the homepage: ${unreached.slice(0, 5).join(", ")}`);

  const projectPaths = [...reached].filter((path) => path.startsWith("/p/"));
  for (let start = 0; start < projectPaths.length; start += 20) await Promise.all(projectPaths.slice(start, start + 20).map(visit));

  const listed = [...(await get("/sitemap.xml")).body.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
  const indexable = ["/", ...lists, ...articles, ...projectPaths.filter((path) => mainEntry(path.slice(3)) === path.slice(3))].map((path) => `${SITE}${path}`);
  if (new Set(listed).size !== listed.length) problems.push("the sitemap lists an address twice");
  for (const url of listed) if (!indexable.includes(url)) problems.push(`the sitemap lists ${url}, which it should not`);
  for (const url of indexable) if (!listed.includes(url)) problems.push(`the sitemap leaves out ${url}`);
  return problems;
}
