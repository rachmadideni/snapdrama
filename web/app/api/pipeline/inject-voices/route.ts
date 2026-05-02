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

const ArcSchema = z.object({
  title: z.string(),
  theme: z.string(),
  hookPremise: z.string(),
  twist: z.string(),
  characters: z.array(z.object({ name: z.string() }).passthrough()).min(1),
  locations: z.array(z.string()).min(1),
  acts: z.array(z.object({ act: z.string() }).passthrough()).min(1),
  episodes: z.array(z.object({ index: z.coerce.number(), title: z.string() }).passthrough()).min(1),
});

const BeatSheetSchema = z.object({
  episodeIndex: z.coerce.number(),
  episodeTitle: z.string(),
  beats: z.array(z.object({ kind: z.string() }).passthrough()),
}).passthrough();

const VoiceProfileSchema = z.object({
  character: z.object({ name: z.string() }).passthrough().optional(),
  name: z.string().optional(),
  voiceNotes: z.string().optional(),
  exampleLines: z.array(z.string()).optional().default([]),
}).passthrough();

const InjectVoicesBodySchema = z.object({
  brief: BriefSchema,
  arc: ArcSchema,
  beatSheets: z.array(BeatSheetSchema).min(1),
  voiceProfiles: z.array(VoiceProfileSchema).min(1),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);

  if (body?.brief) {
    body.brief.episodes = Number(body.brief.episodes);
    body.brief.episodeLengthSec = Number(body.brief.episodeLengthSec);
  }

  const parsed = InjectVoicesBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const { brief, arc, beatSheets, voiceProfiles } = parsed.data;
  const job = await pipelineQueue.add("inject-voices", {
    type: "inject-voices",
    brief,
    arc,
    beatSheets,
    voiceProfiles,
  });

  return NextResponse.json({ jobId: job.id, type: "inject-voices", status: "queued" });
}
