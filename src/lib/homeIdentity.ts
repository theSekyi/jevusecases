import type { Metadata } from "next";
import { SITE_NAME, SITE_URL } from "@/lib/site";

const HOME_URL = `${SITE_URL}/`;

/** How the homepage names itself in search results and link previews. */
export function homeMetadata(projectCount: number): Metadata {
  const count = projectCount.toLocaleString("en-US");
  const projects = projectCount === 1 ? "project" : "projects";
  const name = "Jev Use Cases and Examples";
  const title = projectCount === 0 ? name : `${name} | ${count} ${projectCount === 1 ? "Project" : "Projects"}`;
  const description =
    `Browse ${projectCount === 0 ? projects : `${count} ${projects}`} built with or around Jev, TypeSafe AI's model for structured decisions. ` +
    "See how each one works, with links to the code where it is public.";
  return {
    title,
    description,
    alternates: { canonical: HOME_URL },
    openGraph: { siteName: SITE_NAME, type: "website", url: HOME_URL, title, description },
    twitter: { card: "summary_large_image", title, description },
  };
}

/** Tells Google the site's name. It belongs on the homepage only. "<" is escaped so the text can't close its script tag. */
export function websiteJsonLd(): string {
  return JSON.stringify({ "@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, url: HOME_URL }).replace(/</g, "\\u003c");
}
