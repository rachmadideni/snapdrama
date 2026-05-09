import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characterRefPacks } from "@/lib/db/schema";
import { eq, and, isNotNull } from "drizzle-orm";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await params;

  // Approve all packs that have a portrait — skip those without
  const result = await db
    .update(characterRefPacks)
    .set({ approved: true })
    .where(
      and(
        eq(characterRefPacks.projectId, projectId),
        isNotNull(characterRefPacks.portraitUrl),
      ),
    )
    .returning({ id: characterRefPacks.id, characterId: characterRefPacks.characterId });

  return NextResponse.json({ approved: result.length, characters: result.map((r) => r.characterId) });
}
