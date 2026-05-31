import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characterRefPacks } from "@/lib/db/schema";
import { isNotNull } from "drizzle-orm";

export async function GET() {
  const rows = await db
    .select({
      url:         characterRefPacks.referenceImageUrl,
      characterId: characterRefPacks.characterId,
    })
    .from(characterRefPacks)
    .where(isNotNull(characterRefPacks.referenceImageUrl));

  // Deduplicate by URL, keep first occurrence
  const seen = new Set<string>();
  const photos = rows.filter((r) => {
    if (!r.url || seen.has(r.url)) return false;
    seen.add(r.url);
    return true;
  }) as { url: string; characterId: string }[];

  return NextResponse.json({ photos });
}
