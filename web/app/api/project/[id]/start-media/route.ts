import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { projects, characterRefPacks } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { pipelineQueue } from "@/lib/queue";
import type { Brief } from "@snapdrama/mastra-pipeline";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await params;

  const [project] = await db
    .select({ brief: projects.brief, status: projects.status })
    .from(projects)
    .where(eq(projects.id, projectId));

  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  // Gate: all character ref packs must have a portrait and be approved.
  const packs = await db
    .select({
      characterId: characterRefPacks.characterId,
      portraitUrl: characterRefPacks.portraitUrl,
      approved:    characterRefPacks.approved,
    })
    .from(characterRefPacks)
    .where(eq(characterRefPacks.projectId, projectId));

  if (packs.length > 0) {
    const noPortrait = packs.filter((p) => !p.portraitUrl).map((p) => p.characterId);
    const notApproved = packs.filter((p) => p.portraitUrl && !p.approved).map((p) => p.characterId);

    if (noPortrait.length > 0) {
      return NextResponse.json(
        {
          error:      "CHARACTER_REFS_NOT_READY",
          message:    `${noPortrait.length} character(s) are missing portraits. Generate portraits first.`,
          characters: noPortrait,
          action:     "generate_portraits",
        },
        { status: 409 },
      );
    }

    if (notApproved.length > 0) {
      return NextResponse.json(
        {
          error:      "CHARACTER_REFS_NOT_APPROVED",
          message:    `${notApproved.length} character(s) have portraits but are not approved yet.`,
          characters: notApproved,
          action:     "approve_refs",
        },
        { status: 409 },
      );
    }
  }

  await db.update(projects).set({ status: "running", updatedAt: new Date() }).where(eq(projects.id, projectId));

  const job = await pipelineQueue.add("media", {
    type: "media",
    brief: (project.brief ?? {}) as Brief,
    projectId,
  });

  return NextResponse.json({ jobId: job.id, projectId });
}
