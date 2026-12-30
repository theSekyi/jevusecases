export const routingPath = "/guides/jev-model-routing";
export const routingTitle = "Jev model routing for Claude Code and Codex";
export const routingDescription =
  "Compare six Jev decisions on three coding prompts. See how confidence, a warm cache and an unavailable router change which model gets the turn.";

export const routingProjects = [
  { id: "gargpratyush-jev-router", name: "jev-router", task: "Choose a model", detail: "Start with the available model IDs. Map the raw choice to a tier, then check confidence and context size before switching." },
  { id: "godsboy-jev-agent-skill-router", name: "Jev Agent Skill Router", task: "Decide whether a skill is needed", detail: "A poem about the weather needs no forecast. The router skipped that skill in our test. Jev also picked the right skill for three direct requests, but the router’s cutoffs sent all three to review." },
  { id: "billionsbobby-jevrouter", name: "JevRouter", task: "Select a tool", detail: "For a calendar lookup, we offered a shared MCP tool and a local CLI mirror. Removing the shared option changed the choice to the mirror. The router executed neither." },
  { id: "jkudish-jev-mcp", name: "Jev MCP", task: "Check the answer", detail: "A request for a refund ranked first for relevance. Verification still found no evidence that the refund had been paid. Pick the operation that answers the actual question." },
] as const;

