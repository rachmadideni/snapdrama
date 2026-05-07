import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pipelineQueue } from "@/lib/queue";
import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";

const StartBodySchema = z.object({
  type: z.enum(["full", "story", "script", "critic", "media"]).default("full"),
  projectId: z.string().uuid().optional(), // resume existing project
  brief: z.object({
    logline: z.string().min(20).max(500),
    genre: z.enum(["romance", "revenge", "mystery", "thriller", "comedy", "fantasy"]),
    tone: z.enum(["dramatic", "campy", "dark", "uplifting", "tragic"]),
    audience: z.string(),
    language: z.enum(["en", "id"]),
    episodes: z.coerce.number().int(),
    episodeLengthSec: z.coerce.number().int(),
    format: z.enum(["9:16", "16:9", "1:1"]),
    hooksNeeded: z.array(z.enum(["cliffhanger", "plot_twist", "mystery", "romance_tension"])),
    references: z.array(z.string()).default([]),
  }),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);

  // Coerce number fields manually — HTML inputs always return strings
  if (body?.brief) {
    body.brief.episodes = Number(body.brief.episodes);
    body.brief.episodeLengthSec = Number(body.brief.episodeLengthSec);
  }

  const parsed = StartBodySchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const { type, brief, projectId: existingProjectId } = parsed.data;

  // Create or reuse project record
  let projectId: string;
  if (existingProjectId) {
    projectId = existingProjectId;
    const { eq } = await import("drizzle-orm");
    await db.update(projects)
      .set({ status: "running", updatedAt: new Date() })
      .where(eq(projects.id, existingProjectId));
  } else {
    const [project] = await db.insert(projects)
      .values({ brief: brief as Record<string, unknown>, status: "running" })
      .returning({ id: projects.id });
    projectId = project.id;
  }

  const job = await pipelineQueue.add(type, { type, brief, projectId });

  return NextResponse.json({ jobId: job.id, projectId, type, status: "queued" });
}
