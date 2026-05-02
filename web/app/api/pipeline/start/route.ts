import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { pipelineQueue } from "@/lib/queue";

const StartBodySchema = z.object({
  type: z.enum(["full", "story", "script", "critic", "media"]).default("full"),
  brief: z.object({
    logline: z.string().min(20).max(500),
    genre: z.enum(["romance", "revenge", "mystery", "thriller", "comedy", "fantasy"]),
    tone: z.enum(["dramatic", "campy", "dark", "uplifting", "tragic"]),
    audience: z.string(),
    language: z.enum(["en", "id", "zh", "es"]),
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

  const { type, brief } = parsed.data;
  const job = await pipelineQueue.add(type, { type, brief });

  return NextResponse.json({ jobId: job.id, type, status: "queued" });
}
