import { expect, test } from "vitest";
import { homeMetadata, websiteJsonLd } from "../homeIdentity";

test("the homepage names the directory and its size", () => {
  expect(homeMetadata(1356)).toEqual({
    title: "Jev Use Cases and Examples | 1,356 Projects",
    description:
      "Browse 1,356 projects built with or around Jev, TypeSafe AI's model for structured decisions. See how each one works, with links to the code where it is public.",
    alternates: { canonical: "https://www.jevusecases.com/" },
    openGraph: {
      siteName: "jevusecases",
      type: "website",
      url: "https://www.jevusecases.com/",
      title: "Jev Use Cases and Examples | 1,356 Projects",
      description:
        "Browse 1,356 projects built with or around Jev, TypeSafe AI's model for structured decisions. See how each one works, with links to the code where it is public.",
    },
    twitter: {
      card: "summary_large_image",
      title: "Jev Use Cases and Examples | 1,356 Projects",
      description:
        "Browse 1,356 projects built with or around Jev, TypeSafe AI's model for structured decisions. See how each one works, with links to the code where it is public.",
    },
  });
});

test("one project is not called projects", () => {
  expect(homeMetadata(1).title).toBe("Jev Use Cases and Examples | 1 Project");
  expect(homeMetadata(1).description).toMatch(/^Browse 1 project built with or around Jev/);
});

test("an empty directory claims no number", () => {
  expect(homeMetadata(0).title).toBe("Jev Use Cases and Examples");
  expect(homeMetadata(0).description).toMatch(/^Browse projects built with or around Jev/);
});

test("the structured data names the site at its canonical address", () => {
  expect(JSON.parse(websiteJsonLd())).toEqual({
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "jevusecases",
    url: "https://www.jevusecases.com/",
  });
});
