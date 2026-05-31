import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { clips, projects, characterRefPacks } from "@/lib/db/schema";
import { eq, asc } from "drizzle-orm";

interface BeatSheet {
  episodeIndex: number;
  beats: Array<{
    kind?: string;
    description?: string;
    characters?: string[];
    location?: string;
  }>;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const [clipRows, projectRow, refPacks] = await Promise.all([
    db.select().from(clips).where(eq(clips.projectId, id)).orderBy(asc(clips.episodeNum), asc(clips.clipIndex)),
    db.select({ beatSheets: projects.beatSheets, arc: projects.arc }).from(projects).where(eq(projects.id, id)),
    db.select({ characterId: characterRefPacks.characterId, portraitUrl: characterRefPacks.portraitUrl, referenceImageUrl: characterRefPacks.referenceImageUrl })
      .from(characterRefPacks).where(eq(characterRefPacks.projectId, id)),
  ]);

  // Build portrait lookup: characterId → best reference URL
  const portraitMap: Record<string, string> = {};
  for (const p of refPacks) {
    if (p.portraitUrl || p.referenceImageUrl) {
      portraitMap[p.characterId] = p.portraitUrl ?? p.referenceImageUrl!;
    }
  }

  function toCharId(name: string): string {
    return name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
  }

  // Build beat description lookup from project's beatSheets JSONB
  const beatSheets: BeatSheet[] = (() => {
    try {
      const raw = projectRow[0]?.beatSheets;
      if (!raw) return [];
      return typeof raw === "string" ? JSON.parse(raw) : raw as BeatSheet[];
    } catch { return []; }
  })();

  const beatMap: Record<string, { description?: string; characters?: string[]; location?: string }> = {};
  for (const sheet of beatSheets) {
    sheet.beats?.forEach((beat, idx) => {
      beatMap[`${sheet.episodeIndex}-${idx}`] = {
        description: beat.description,
        characters:  beat.characters,
        location:    beat.location,
      };
    });
  }

  // Enrich clips with beat context + character portrait URLs for I2I regenerate
  const enriched = clipRows.map((c) => {
    const key = `${c.episodeNum}-${c.clipIndex}`;
    const beat = beatMap[key];
    const beatChars = beat?.characters ?? [];
    const referenceImageUrls = beatChars
      .map((name) => portraitMap[toCharId(name)])
      .filter(Boolean) as string[];
    return {
      ...c,
      beatDescription:    beat?.description ?? null,
      beatCharacters:     beatChars,
      beatLocation:       beat?.location ?? null,
      referenceImageUrls, // portrait URLs for I2I regenerate
    };
  });

  return NextResponse.json({ clips: enriched });
}
