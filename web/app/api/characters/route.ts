import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characters } from "@/lib/db/schema";
import { CharacterSchema } from "@/lib/schemas";
import { desc } from "drizzle-orm";

function compileAppearancePrompt(data: ReturnType<typeof CharacterSchema.parse>): string {
  const parts: string[] = [];
  if (data.ethnicity) parts.push(data.ethnicity.replace("-", " "));
  if (data.gender)    parts.push(data.gender);
  if (data.faceDescription)  parts.push(data.faceDescription);
  if (data.hairDescription)  parts.push(data.hairDescription);
  if (data.signatureOutfit)  parts.push(data.signatureOutfit);
  if (data.colorPalette)     parts.push(`${data.colorPalette} color tone`);
  if (data.defaultExpression) parts.push(data.defaultExpression);
  return parts.join(", ");
}

export async function GET() {
  const rows = await db.select().from(characters).orderBy(desc(characters.createdAt));
  return NextResponse.json({ characters: rows });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = CharacterSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const appearancePrompt = compileAppearancePrompt(d);

  const [character] = await db
    .insert(characters)
    .values({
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
    })
    .returning();

  return NextResponse.json(character, { status: 201 });
}
