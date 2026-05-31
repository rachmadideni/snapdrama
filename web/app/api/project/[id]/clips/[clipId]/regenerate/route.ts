import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { clips } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { uploadBuffer } from "@/lib/minio";
import crypto from "crypto";

export const maxDuration = 60;

const BASE_URL = process.env.LLM_BASE_URL ?? "https://ark.ap-southeast.bytepluses.com/api/v3";
const API_KEY  = process.env.LLM_API_KEY  ?? "";
const MODEL    = "seedream-4-0-250828";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; clipId: string }> },
) {
  const { id: projectId, clipId } = await params;
  if (!API_KEY) return NextResponse.json({ error: "LLM_API_KEY not set" }, { status: 500 });

  const body = await req.json().catch(() => ({})) as { prompt?: string; referenceImageUrls?: string[] };
  const { prompt, referenceImageUrls = [] } = body;
  if (!prompt?.trim()) return NextResponse.json({ error: "prompt required" }, { status: 400 });

  const [clip] = await db
    .select()
    .from(clips)
    .where(and(eq(clips.id, clipId), eq(clips.projectId, projectId)));
  if (!clip) return NextResponse.json({ error: "Clip not found" }, { status: 404 });

  // Generate new image
  const useI2I = referenceImageUrls.length > 0;
  const reqBody: Record<string, unknown> = {
    model:           MODEL,
    prompt:          prompt.trim(),
    response_format: "url",
    size:            "1K",
    watermark:       false,
  };
  if (useI2I) {
    reqBody.image                       = referenceImageUrls;
    reqBody.sequential_image_generation = "disabled";
  }

  const genRes = await fetch(`${BASE_URL}/images/generations`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify(reqBody),
  });

  if (!genRes.ok) {
    const text = await genRes.text();
    return NextResponse.json({ error: `BytePlus ${genRes.status}`, detail: text }, { status: 502 });
  }

  const json = await genRes.json() as { data: { url: string }[] };
  const imageUrl = json.data?.[0]?.url;
  if (!imageUrl) return NextResponse.json({ error: "No image URL in response" }, { status: 502 });

  // Download + upload to R2
  const imgRes = await fetch(imageUrl);
  if (!imgRes.ok) return NextResponse.json({ error: "Failed to download image" }, { status: 502 });

  const buffer      = Buffer.from(await imgRes.arrayBuffer());
  const hash        = crypto.createHash("md5").update(buffer).digest("hex").slice(0, 8);
  const key         = `projects/${projectId}/clips/${clipId}_${hash}.jpg`;
  const r2Url       = await uploadBuffer(buffer, "image/jpeg", key);

  const [updated] = await db
    .update(clips)
    .set({ imageUrl: r2Url, imageHash: hash, scenePrompt: prompt.trim(), updatedAt: new Date() })
    .where(eq(clips.id, clipId))
    .returning();

  return NextResponse.json(updated);
}
