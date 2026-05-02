import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pipelineQueue } from "@/lib/queue";

const BriefSchema = z.object({
  logline: z.string().min(20).max(500),
  genre: z.enum(["romance", "revenge", "mystery", "thriller", "comedy", "fantasy"]),
  tone: z.enum(["dramatic", "campy", "dark", "uplifting", "tragic"]),
  audience: z.string(),
  language: z.enum(["en", "id", "zh", "es"]),
  episodes: z.coerce.number().int().min(1).max(120),
  episodeLengthSec: z.coerce.number().int().min(30).max(300),
  format: z.enum(["9:16", "16:9", "1:1"]),
  hooksNeeded: z.array(z.enum(["cliffhanger", "plot_twist", "mystery", "romance_tension"])),
  references: z.array(z.string()).default([]),
});

const BodySchema = z.object({
  brief: BriefSchema,
  arc: z.record(z.unknown()),
  beatSheets: z.array(z.record(z.unknown())).min(1),
  voiceProfiles: z.array(z.record(z.unknown())).min(1),
  scripts: z.array(z.record(z.unknown())).min(1),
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

  const { brief, arc, beatSheets, voiceProfiles, scripts } = parsed.data;
  const job = await pipelineQueue.add("save-manual", {
    type: "save-manual",
    brief,
    arc,
    beatSheets,
    voiceProfiles,
    scripts,
  });

  return NextResponse.json({ jobId: job.id, type: "save-manual", status: "queued" });
}
