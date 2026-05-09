import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { projects, characterRefPacks } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { CharRefPanel } from "@/components/studio/char-ref-panel";

interface Props {
  params: Promise<{ projectId: string }>;
}

export default async function RefsPage({ params }: Props) {
  const { projectId } = await params;

  const [project] = await db
    .select({ id: projects.id, arc: projects.arc })
    .from(projects)
    .where(eq(projects.id, projectId));

  if (!project) notFound();

  const packs = await db
    .select()
    .from(characterRefPacks)
    .where(eq(characterRefPacks.projectId, projectId));

  const title =
    (project.arc as { title?: string } | null)?.title ?? "Untitled Project";

  return (
    <div className="mx-auto max-w-5xl px-6 py-8">
      {/* Breadcrumb */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
            <a href={`/studio/production/${projectId}`} className="hover:text-foreground transition-colors">
              Production
            </a>
            <span>▸</span>
            <span className="text-foreground">Character Refs</span>
          </div>
          <h1 className="text-xl font-semibold">Character References</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Auto-generate portraits using Seedream-4 (I2I). Approve before starting media production.
          </p>
        </div>
        <div className="text-xs text-muted-foreground">{title}</div>
      </div>

      <CharRefPanel packs={packs} projectId={projectId} />
    </div>
  );
}
