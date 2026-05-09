import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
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

  // Update status to running
  await db.update(projects).set({ status: "running", updatedAt: new Date() }).where(eq(projects.id, projectId));

  const job = await pipelineQueue.add("media", {
    type: "media",
    brief: (project.brief ?? {}) as Brief,
    projectId,
  });

  return NextResponse.json({ jobId: job.id, projectId });
}
