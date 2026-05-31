import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characters } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { uploadBuffer } from "@/lib/minio";

export const maxDuration = 60;

const BASE_URL = process.env.LLM_BASE_URL ?? "https://ark.ap-southeast.bytepluses.com/api/v3";
const API_KEY  = process.env.LLM_API_KEY  ?? "";
const MODEL    = "seedream-4-0-250828"; // activated on BytePlus account, supports T2I + I2I

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  if (!API_KEY) return NextResponse.json({ error: "LLM_API_KEY not set" }, { status: 500 });

  const [character] = await db.select().from(characters).where(eq(characters.id, id));
  if (!character) return NextResponse.json({ error: "Character not found" }, { status: 404 });
  if (!character.appearancePrompt) {
    return NextResponse.json({ error: "No appearance prompt — fill Visual Anchor fields first" }, { status: 400 });
  }

  const hasRef = !!character.referenceImageUrl;

  const body: Record<string, unknown> = {
    model:           MODEL,
    prompt:          character.appearancePrompt,
    response_format: "url",
    size:            "2K",
    watermark:       false,
  };

  if (hasRef) {
    body.image                       = [character.referenceImageUrl];
    body.sequential_image_generation = "disabled";
  }

  const genRes = await fetch(`${BASE_URL}/images/generations`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify(body),
  });

  if (!genRes.ok) {
    const text = await genRes.text();
    return NextResponse.json({ error: `BytePlus image gen failed: ${genRes.status}`, detail: text }, { status: 502 });
  }

  const json = await genRes.json() as { data: { url: string }[] };
  const imageUrl = json.data?.[0]?.url;
  if (!imageUrl) return NextResponse.json({ error: "No image URL in response" }, { status: 502 });

  // Download + upload to R2
  const imgRes = await fetch(imageUrl);
  if (!imgRes.ok) return NextResponse.json({ error: "Failed to download generated image" }, { status: 502 });

  const buffer      = Buffer.from(await imgRes.arrayBuffer());
  const contentType = imgRes.headers.get("content-type") ?? "image/jpeg";
  const ext         = contentType.includes("png") ? "png" : "jpg";
  const key         = `characters/portraits/${id}.${ext}`;
  const portraitUrl = await uploadBuffer(buffer, contentType, key);

  const [updated] = await db
    .update(characters)
    .set({ portraitUrl, updatedAt: new Date() })
    .where(eq(characters.id, id))
    .returning();

  return NextResponse.json(updated);
}
