import { longDate } from "@/lib/longDate";

interface Detail {
  label: string;
  value: string;
}

/** What GitHub said about a repository on a given day, from scripts/refresh-github-facts.ts. */
export type GithubFacts =
  | { checked: string; missing: true }
  | {
      checked: string;
      missing?: undefined;
      repository: string;
      /** An SPDX identifier, "Other" for a licence GitHub doesn't recognise, or null when it found none. */
      license: string | null;
      language: string | null;
      /** The day of the last commit on the default branch. */
      lastCommit: string | null;
      stars: number;
      archived: boolean;
    };

/** The facts as they read on a project's page. What GitHub didn't say is said to be unknown, never left to guess. */
export function repositoryDetails(facts: GithubFacts): Detail[] {
  if (facts.missing) return [{ label: "Repository", value: "Not found on GitHub. It may be private, renamed or deleted." }];
  return [
    { label: "Licence", value: facts.license ?? "None found" },
    { label: "Main language", value: facts.language ?? "Unknown" },
    { label: "Last commit", value: facts.lastCommit ? longDate(facts.lastCommit) : "No commits" },
    { label: "Stars", value: facts.stars.toLocaleString("en-US") },
    ...(facts.archived ? [{ label: "Status", value: "Archived by its owner" }] : []),
  ];
}
