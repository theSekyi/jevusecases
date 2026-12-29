import type { Project } from "@/lib/projects";

const MAX_RELATED = 6;
/** A term in more than this share of projects ("agent", "model") says little about what a project is for. */
const COMMON_SHARE = 0.05;
/** The share means nothing in a small directory, so a term this rare always counts. */
const ALWAYS_RARE = 10;
/** Two unusual shared words, or one plus the same category, is the least that reads as related. */
const MIN_SHARED = 2;

function terms(project: Project): Set<string> {
  return new Set(`${project.project} ${project.description} ${project.how_used_jev ?? ""}`.toLowerCase().match(/[a-z][a-z0-9]{3,}/g));
}

function repository(project: Project): string | null {
  return project.github?.toLowerCase().replace(/(\.git)?\/*$/, "") ?? null;
}

/**
 * Finds, for any project, up to six others about the same thing: they share unusual words, and the same category
 * counts in their favour. A project with few real matches gets few links. Another entry for the same repository is
 * the same project, so it is never offered as a related one.
 */
export function relatedProjectFinder(projects: Project[]): (project: Project) => Project[] {
  const termsOf = new Map(projects.map((project) => [project.id, terms(project)]));
  const withTerm = new Map<string, Project[]>();
  for (const project of projects) {
    for (const term of termsOf.get(project.id)!) withTerm.set(term, [...(withTerm.get(term) ?? []), project]);
  }

  return (project) => {
    const matches = new Map<string, { project: Project; shared: number; weight: number }>();
    for (const term of termsOf.get(project.id) ?? terms(project)) {
      const users = withTerm.get(term) ?? [];
      if (users.length < 2 || users.length > Math.max(ALWAYS_RARE, projects.length * COMMON_SHARE)) continue;
      for (const user of users) {
        const match = matches.get(user.id) ?? { project: user, shared: 0, weight: 0 };
        match.shared += 1;
        match.weight += Math.log(projects.length / users.length);
        matches.set(user.id, match);
      }
    }
    const ranked = [...matches.values()]
      .filter((match) => match.project.id !== project.id)
      .filter((match) => !repository(project) || repository(match.project) !== repository(project))
      .map((match) => ({ ...match, sameCategory: match.project.category === project.category }))
      .filter((match) => match.shared + (match.sameCategory ? 1 : 0) >= MIN_SHARED)
      .map((match) => ({ ...match, score: match.weight * (match.sameCategory ? 1.5 : 1) }))
      .sort((a, b) => b.score - a.score || (a.project.id < b.project.id ? -1 : 1));
    return ranked.slice(0, MAX_RELATED).map((match) => match.project);
  };
}
