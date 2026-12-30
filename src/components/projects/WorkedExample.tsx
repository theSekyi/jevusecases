import examples from "@/data/examples.json";
import { routingPath, routingProjects } from "@/lib/routingGuide";
import { projectPath } from "@/lib/site";

export function exampleFor(id: string) {
  return Object.hasOwn(examples, id) ? examples[id as keyof typeof examples] : undefined;
}

const linkClass = "text-bp-accent underline underline-offset-4";

export function WorkedExample({ id }: { id: string }) {
  const example = exampleFor(id);
  if (!example) return null;
  const routing = routingProjects.some((entry) => entry.id === id);
  const pairs: Record<string, [string, string]> = {
    "tamaratran-fast-jev-compaction": ["tamaratran-jev-pruner", "Compare trimming output before it enters the conversation"],
    "tamaratran-jev-pruner": ["tamaratran-fast-jev-compaction", "Compare compacting a conversation after the run"],
  };
  const pair = pairs[id];
  return (
    <section id="worked-example" aria-labelledby="example-heading" className="flex scroll-mt-8 flex-col gap-4 border-t border-bp-hairline pt-6">
      <div className="flex flex-col gap-2">
        <p className="font-bp-mono text-xs text-bp-secondary">Worked example · {example.method}</p>
        <h2 id="example-heading" className="text-balance text-xl font-semibold tracking-tight">{example.title}</h2>
      </div>
      <p className="text-[15px] leading-relaxed text-bp-secondary">{example.setup}</p>
      <div className="rounded-lg border border-bp-hairline bg-bp-bg p-4">
        <h3 className="mb-1 text-sm font-semibold">What we found</h3>
        <p className="text-[15px] leading-relaxed">{example.result}</p>
      </div>
      <p className="text-[15px] leading-relaxed text-bp-secondary">{example.limit}</p>
      <p className="text-xs leading-relaxed text-bp-muted">
        {id !== "realzachi-pg-jev" && id !== "anessbelbati-jev-rerank-bench" && "Jev 1.13.0 · "}
        Checked <time dateTime="2026-12-29">29 December 2026</time> ·{" "}
        <a className={linkClass} href={example.source} data-track="source" data-track-project={id}>Source at tested revision</a>
      </p>
      {routing && <a className={`text-sm ${linkClass}`} href={routingPath}>Jev model routing for Claude Code and Codex</a>}
      {pair && <a className={`text-sm ${linkClass}`} href={projectPath(pair[0])} data-track="project_open" data-track-project={pair[0]}>{pair[1]}</a>}
    </section>
  );
}

