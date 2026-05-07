import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pipelineQueue } from "@/lib/queue";
import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

const BodySchema = z.object({
  projectId: z.string().uuid(),
  episodes: z.array(z.number().int().min(1)).min(1).max(60),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", issues: parsed.error.issues }, { status: 400 });
  }

  const { projectId, episodes } = parsed.data;

  const [project] = await db
    .select({ id: projects.id, scripts: projects.scripts })
    .from(projects)
    .where(eq(projects.id, projectId));

  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
  if (!project.scripts) return NextResponse.json({ error: "Project has no dialogue scripts." }, { status: 422 });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const job = await (pipelineQueue as any).add("browser-audio-gen", {
    type: "browser-audio-gen",
    brief: {} as never,
    projectId,
    episodes,
  });

  return NextResponse.json({ jobId: job.id, projectId, status: "queued" }, { status: 201 });
}
