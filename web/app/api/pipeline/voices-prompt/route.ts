import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildVoiceProfilesPrompt } from "@/lib/voices-prompt";

const BodySchema = z.object({
  brief: z.object({
    genre: z.string(),
    tone: z.string(),
  }).passthrough(),
  arc: z.object({
    title: z.string(),
    theme: z.string(),
    characters: z.array(z.object({
      name: z.string(),
      role: z.string().optional(),
      age: z.coerce.number().optional(),
      traits: z.array(z.string()).optional().default([]),
    })).min(1),
  }).passthrough(),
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

  const { brief, arc } = parsed.data;
  const prompt = buildVoiceProfilesPrompt(brief, arc);
  return NextResponse.json({ prompt });
}
