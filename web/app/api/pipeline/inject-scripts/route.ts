import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pipelineQueue } from "@/lib/queue";
import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";

const BriefSchema = z.object({
  logline: z.string().min(20).max(500),
  genre: z.enum(["romance", "revenge", "mystery", "thriller", "comedy", "fantasy"]),
  tone: z.enum(["dramatic", "campy", "dark", "uplifting", "tragic"]),
  audience: z.string(),
  language: z.enum(["en", "id"]),
  episodes: z.coerce.number().int().min(1).max(120),
  episodeLengthSec: z.coerce.number().int().min(30).max(300),
  format: z.enum(["9:16", "16:9", "1:1"]),
  hooksNeeded: z.array(z.enum(["cliffhanger", "plot_twist", "mystery", "romance_tension"])),
  references: z.array(z.string()).default([]),
});

const PromptsSchema = z.object({
  arc: z.string().optional(),
  beats: z.string().optional(),
  voices: z.string().optional(),
  scripts: z.string().optional(),
}).optional();

const BodySchema = z.object({
  brief: BriefSchema,
  prompts: PromptsSchema,
  arc: z.record(z.string(), z.unknown()),
  beatSheets: z.array(z.record(z.string(), z.unknown())).min(1),
  voiceProfiles: z.array(z.record(z.string(), z.unknown())).min(1),
  scripts: z.array(z.record(z.string(), z.unknown())).min(1),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);

  if (body?.brief) {
    body.brief.episodes = Number(body.brief.episodes);
    body.brief.episodeLengthSec = Number(body.brief.episodeLengthSec);
  }

  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const { brief, prompts, arc, beatSheets, voiceProfiles, scripts } = parsed.data;

  const [project] = await db.insert(projects).values({
    status: "complete",
    brief,
    prompts: prompts ?? null,
    arc,
    beatSheets,
    voiceProfiles,
    scripts,
  }).returning({ id: projects.id });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const job = await (pipelineQueue as any).add("save-manual", {
    type: "save-manual",
    brief,
    arc,
    beatSheets,
    voiceProfiles,
    scripts,
  });

  return NextResponse.json({ projectId: project.id, jobId: job.id, status: "saved" });
}
