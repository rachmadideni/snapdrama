import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildScriptsPrompt } from "@/lib/scripts-prompt";

const BeatSchema = z.object({
  kind: z.string(),
  startSec: z.coerce.number().default(0),
  endSec: z.coerce.number().default(15),
  description: z.string().default(""),
  characters: z.array(z.string()).default([]),
  location: z.string().default(""),
}).passthrough();

const BeatSheetSchema = z.object({
  episodeIndex: z.coerce.number(),
  episodeTitle: z.string(),
  beats: z.array(BeatSchema),
}).passthrough();

const VoiceProfileSchema = z.object({
  character: z.object({ name: z.string() }).passthrough().optional(),
  name: z.string().optional(),
  voiceNotes: z.string().optional().default(""),
  exampleLines: z.array(z.string()).optional().default([]),
}).passthrough();

const BodySchema = z.object({
  brief: z.object({
    genre: z.string(),
    tone: z.string(),
    episodeLengthSec: z.coerce.number().int().min(30).max(300),
  }).passthrough(),
  arc: z.object({
    title: z.string(),
    theme: z.string(),
  }).passthrough(),
  beatSheets: z.array(BeatSheetSchema).min(1),
  voiceProfiles: z.array(VoiceProfileSchema).min(1),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);

  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const { brief, arc, beatSheets, voiceProfiles } = parsed.data;
  const prompt = buildScriptsPrompt(brief, arc, beatSheets, voiceProfiles);
  return NextResponse.json({ prompt });
}
