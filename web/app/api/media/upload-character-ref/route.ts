import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { toCharacterKey, uploadFromUrl } from "@/lib/minio";

const BodySchema = z.object({
  projectId: z.string().uuid(),
  refs: z.record(z.string(), z.string().url()),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", issues: parsed.error.issues }, { status: 400 });
  }

  const { projectId, refs } = parsed.data;

  const [project] = await db
    .select({ id: projects.id, characterRefs: projects.characterRefs })
    .from(projects)
    .where(eq(projects.id, projectId));

  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const minioRefs: Record<string, string> = { ...(project.characterRefs as Record<string, string> ?? {}) };
  const errors: Record<string, string> = {};

  await Promise.all(
    Object.entries(refs).map(async ([charName, sourceUrl]) => {
      try {
        const key = `character-refs/${toCharacterKey(charName)}.jpg`;
        const minioUrl = await uploadFromUrl(sourceUrl, key);
        minioRefs[charName] = minioUrl;
      } catch (err) {
        errors[charName] = err instanceof Error ? err.message : "Upload failed";
      }
    }),
  );

  await db
    .update(projects)
    .set({ characterRefs: minioRefs })
    .where(eq(projects.id, projectId));

  return NextResponse.json({ characterRefs: minioRefs, errors: Object.keys(errors).length ? errors : undefined });
}
