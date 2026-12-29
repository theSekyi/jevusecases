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

/** One spelling for a repository's address: owner and name, whatever the letter case or what follows them. */
export function repositoryKey(github: string | null): string | null {
  if (!github) return null;
  const [owner, name] = new URL(github).pathname.toLowerCase().split("/").filter(Boolean);
  return `https://github.com/${owner}/${name.replace(/\.git$/, "")}`;
}

/** What two entries for one project have in common: the repository, and the folder when the link names one. */
export function sourceKey(github: string | null): string | null {
  if (!github) return null;
  const folder = new URL(github).pathname.toLowerCase().split("/").filter(Boolean).slice(2).join("/");
  return folder ? `${repositoryKey(github)}/${folder}` : repositoryKey(github);
}
