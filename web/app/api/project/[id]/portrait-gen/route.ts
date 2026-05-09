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
  const { id } = await params;

  const [project] = await db
    .select({ brief: projects.brief })
    .from(projects)
    .where(eq(projects.id, id));

  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const job = await pipelineQueue.add("portrait-gen", {
    type: "portrait-gen",
    brief: (project.brief ?? {}) as Brief,
    projectId: id,
  });

  return NextResponse.json({ jobId: job.id });
}
