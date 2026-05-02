import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildBeatsPrompt } from "@/lib/beats-prompt";

const BodySchema = z.object({
  brief: z.object({
    episodeLengthSec: z.coerce.number().int().min(30).max(300),
  }).passthrough(),
  arc: z.object({
    title: z.string(),
    characters: z.array(z.object({ name: z.string() }).passthrough()).min(1),
    locations: z.array(z.string()).min(1),
    episodes: z.array(z.object({
      index: z.coerce.number(),
      title: z.string(),
      synopsis: z.string().optional().default(""),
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
  const prompt = buildBeatsPrompt(brief.episodeLengthSec, arc);
  return NextResponse.json({ prompt });
}
