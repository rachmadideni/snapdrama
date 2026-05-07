import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pipelineQueue } from "@/lib/queue";
import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

const TaskSchema = z.object({ ep: z.number().int().min(1), beat: z.number().int().min(0) });

const BodySchema = z.object({
  projectId: z.string().uuid(),
  // Either full episodes OR specific beat tasks
  episodes: z.array(z.number().int().min(1)).min(1).max(60).optional(),
  tasks: z.array(TaskSchema).min(1).optional(),
  characterRefs: z.record(z.string(), z.string()).optional(),
}).refine((d) => d.episodes || d.tasks, { message: "Either episodes or tasks required", path: ["episodes"] });

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", issues: parsed.error.issues }, { status: 400 });
  }

  const { projectId, episodes, tasks, characterRefs } = parsed.data;

  const [project] = await db
    .select({ id: projects.id, beatSheets: projects.beatSheets })
    .from(projects)
    .where(eq(projects.id, projectId));

  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  if (!project.beatSheets) return NextResponse.json({ error: "Project has no beat sheets" }, { status: 422 });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const job = await (pipelineQueue as any).add("browser-image-gen", {
    type: "browser-image-gen",
    brief: {} as never,
    projectId,
    episodes,
    tasks,
    characterRefs,
  });

  return NextResponse.json({ jobId: job.id, projectId, status: "queued" });
}
