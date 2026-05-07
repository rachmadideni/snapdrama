import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { uploadFromUrl } from "@/lib/minio";

const BodySchema = z.object({
  projectId: z.string().uuid(),
  ep: z.number().int().min(1),
  beat: z.number().int().min(0),
  sourceUrl: z.string().url(),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", issues: parsed.error.issues }, { status: 400 });
  }

  const { projectId, ep, beat, sourceUrl } = parsed.data;

  const [project] = await db
    .select({ id: projects.id, imageAssets: projects.imageAssets })
    .from(projects)
    .where(eq(projects.id, projectId));

  if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });

  const key = `scenes/ep${ep}_beat${beat}.jpg`;
  const minioUrl = await uploadFromUrl(sourceUrl, key);

  const existing = (project.imageAssets ?? {}) as Record<string, Record<string, unknown>>;
  const updated = {
    ...existing,
    [ep]: {
      ...(existing[ep] ?? {}),
      [beat]: { url: minioUrl, r2Key: key, generatedAt: new Date().toISOString() },
    },
  };

  await db.update(projects).set({ imageAssets: updated }).where(eq(projects.id, projectId));

  return NextResponse.json({ url: minioUrl });
}
