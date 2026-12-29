import { routingPath, routingTitle } from "@/lib/routingGuide";
import { GeometricField } from "@/components/GeometricField";
import { ProjectCatalogue } from "@/components/ProjectCatalogue";
import { VisitorFeed } from "@/components/VisitorFeed";
import { homeMetadata, websiteJsonLd } from "@/lib/homeIdentity";
import { getProjects } from "@/lib/projects";

export const metadata = homeMetadata(getProjects().length);

export default function Home() {
  return (
    <main className="flex flex-1 flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: websiteJsonLd() }} />
      <GeometricField />
      <ProjectCatalogue live={<VisitorFeed />} />
      <aside aria-label="Developer guide" className="mx-auto w-full max-w-6xl px-6 pb-8 text-sm text-bp-secondary">
        <span className="mr-3 font-bp-mono text-xs">GUIDE</span>
        <a href={routingPath} className="text-bp-accent underline underline-offset-4">{routingTitle}</a>
      </aside>
    </main>
  );
}
