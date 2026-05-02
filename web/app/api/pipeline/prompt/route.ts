import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildArcPrompt, STUB_MEMORY_HITS } from "@/lib/arc-prompt";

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

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);

  if (body?.brief) {
    body.brief.episodes = Number(body.brief.episodes);
    body.brief.episodeLengthSec = Number(body.brief.episodeLengthSec);
  }

  const parsed = BriefSchema.safeParse(body?.brief ?? body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid brief", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const prompt = buildArcPrompt(parsed.data, STUB_MEMORY_HITS);
  return NextResponse.json({ prompt });
}
