import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characters } from "@/lib/db/schema";
import { CharacterSchema } from "@/lib/schemas";
import { eq } from "drizzle-orm";

function compileAppearancePrompt(d: ReturnType<typeof CharacterSchema.parse>): string {
  const parts: string[] = [];
  if (d.ethnicity)         parts.push(d.ethnicity.replace("-", " "));
  if (d.gender)            parts.push(d.gender);
  if (d.faceDescription)   parts.push(d.faceDescription);
  if (d.hairDescription)   parts.push(d.hairDescription);
  if (d.signatureOutfit)   parts.push(d.signatureOutfit);
  if (d.colorPalette)      parts.push(`${d.colorPalette} color tone`);
  if (d.defaultExpression) parts.push(d.defaultExpression);
  return parts.join(", ");
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const [character] = await db.select().from(characters).where(eq(characters.id, id));
  if (!character) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(character);
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const parsed = CharacterSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Validation failed", issues: parsed.error.issues }, { status: 400 });
  }

  const d = parsed.data;
  const appearancePrompt = compileAppearancePrompt(d);

  const [updated] = await db
    .update(characters)
    .set({
      name:               d.name,
      gender:             d.gender ?? null,
      ageRange:           d.ageRange ?? null,
      ethnicity:          d.ethnicity ?? null,
      characterTrope:     d.characterTrope ?? null,
      emotionalType:      d.emotionalType ?? null,
      socialClass:        d.socialClass ?? null,
      referenceImageUrl:  d.referenceImageUrl ?? null,
      referenceImageHash: d.referenceImageHash ?? null,
      faceDescription:    d.faceDescription ?? null,
      hairDescription:    d.hairDescription ?? null,
      signatureOutfit:    d.signatureOutfit ?? null,
      colorPalette:       d.colorPalette ?? null,
      defaultExpression:  d.defaultExpression ?? null,
      signatureEmotion:   d.signatureEmotion ?? null,
      shotStyle:          d.shotStyle ?? null,
      recurringGesture:   d.recurringGesture ?? null,
      speechPattern:      d.speechPattern ?? null,
      personalityTags:    d.personalityTags,
      coreWound:          d.coreWound ?? null,
      signatureConflict:  d.signatureConflict ?? null,
      description:        d.description ?? null,
      appearancePrompt:   appearancePrompt || null,
      updatedAt:          new Date(),
    })
    .where(eq(characters.id, id))
    .returning();

  if (!updated) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(updated);
}
