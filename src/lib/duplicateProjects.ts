/**
 * Projects entered twice, checked by hand: the entry on the left is for the same repository as the one on the right.
 * Both pages stay, so no link breaks, but search engines are told the one on the right is the main one.
 */
export const DUPLICATE_OF: Readonly<Record<string, string>> = {
  "brainstormity-jev-moderation-bot": "real-time-discord-chat-moderator-290c67dc",
  "gamesonrblx-jevbridge": "jevbridge-655d1d70",
  "nasrallah-al-jev-cli": "jev-cli-cfca9402",
};

/** The id of the entry that stands for a project in search results. */
export function mainEntry(id: string): string {
  return DUPLICATE_OF[id] ?? id;
}

/** One spelling for a repository's address, so two entries for it can be compared. */
export function repositoryKey(github: string | null): string | null {
  return github?.toLowerCase().replace(/(\.git)?\/*$/, "") ?? null;
}
