import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { projects, characterRefPacks } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: projectId } = await params;

  const [project] = await db.select({ arc: projects.arc }).from(projects).where(eq(projects.id, projectId));
  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const arc = project.arc as { characters?: Array<{ name: string; role?: string; age?: number; traits?: string[] }> } | null;
  const characters = arc?.characters ?? [];
  if (!characters.length) return NextResponse.json({ created: 0, message: "No characters in arc" });

  let created = 0;
  for (const char of characters) {
    const characterId = char.name
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "");

    const promptParts = [char.name];
    if (char.role) promptParts.push(char.role);
    if (char.age)  promptParts.push(`age ${char.age}`);
    if (char.traits?.length) promptParts.push(char.traits.join(", "));
    const appearancePrompt = promptParts.join(", ");

    const existing = await db
      .select({ id: characterRefPacks.id })
      .from(characterRefPacks)
      .where(and(eq(characterRefPacks.projectId, projectId), eq(characterRefPacks.characterId, characterId)));

    if (existing.length > 0) continue;

    await db.insert(characterRefPacks).values({
      projectId,
      characterId,
      version: 1,
      appearancePrompt,
      approved: false,
    });
    created++;
  }

  return NextResponse.json({ created, total: characters.length });
}
