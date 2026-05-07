import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pipelineQueue } from "@/lib/queue";
import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

const TaskSchema = z.object({ ep: z.number().int().min(1), beat: z.number().int().min(0) });

const BodySchema = z.object({
  projectId: z.string().uuid(),
  tasks: z.array(TaskSchema).min(1),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", issues: parsed.error.issues }, { status: 400 });
  }

  const { projectId, tasks } = parsed.data;

  const [project] = await db
    .select({ id: projects.id, imageAssets: projects.imageAssets })
    .from(projects)
    .where(eq(projects.id, projectId));

  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  if (!project.imageAssets) return NextResponse.json({ error: "Project has no image assets. Generate scene images first." }, { status: 422 });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const job = await (pipelineQueue as any).add("browser-video-gen", {
    type: "browser-video-gen",
    brief: {} as never,
    projectId,
    tasks,
  });

  return NextResponse.json({ jobId: job.id, projectId, status: "queued" }, { status: 201 });
}
