/** The public name of the site, as the header shows it. */
export const SITE_NAME = "jevusecases";

/** The canonical origin. The bare domain redirects here, so links and share cards use it directly. */
export const SITE_URL = "https://www.jevusecases.com";

/** Where a project's own page is on this site. */
export function projectPath(id: string): string {
  return `/p/${encodeURIComponent(id)}`;
}

/** The shareable address of one project: a real page, so X and Slack can read its preview card. */
export function projectUrl(id: string, ref?: string): string {
  return `${SITE_URL}${projectPath(id)}${ref ? `?ref=${ref}` : ""}`;
}
