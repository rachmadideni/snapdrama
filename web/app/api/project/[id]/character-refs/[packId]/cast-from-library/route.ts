import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characterRefPacks, characters } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; packId: string }> },
) {
  const { id: projectId, packId } = await params;
  const { characterId } = await req.json().catch(() => ({}));

  if (!characterId) {
    return NextResponse.json({ error: "characterId required" }, { status: 400 });
  }

  // Load library character
  const [char] = await db
    .select()
    .from(characters)
    .where(eq(characters.id, characterId));

  if (!char) {
    return NextResponse.json({ error: "Character not found" }, { status: 404 });
  }

  // Copy portrait + ref image + appearance prompt into the ref pack
  const refImageUrl = char.referenceImageUrl ?? char.portraitUrl ?? null;

  const [updated] = await db
    .update(characterRefPacks)
    .set({
      referenceImageUrl:  refImageUrl,
      referenceImageHash: char.referenceImageHash ?? null,
      portraitUrl:        char.portraitUrl ?? null,
      appearancePrompt:   char.appearancePrompt ?? null,
      approved:           !!char.portraitUrl,
    })
    .where(
      and(
        eq(characterRefPacks.id, packId),
        eq(characterRefPacks.projectId, projectId),
      ),
    )
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Ref pack not found" }, { status: 404 });
  }

  return NextResponse.json(updated);
}
