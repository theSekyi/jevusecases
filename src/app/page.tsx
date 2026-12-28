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
    </main>
  );
}
