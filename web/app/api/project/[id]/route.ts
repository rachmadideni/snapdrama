import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const [project] = await db
    .select({
      id: projects.id,
      status: projects.status,
      createdAt: projects.createdAt,
      brief: projects.brief,
      arc: projects.arc,
      beatSheets: projects.beatSheets,
      characterSheets: projects.characterSheets,
      scripts: projects.scripts,
      imageAssets: projects.imageAssets,
      characterRefs: projects.characterRefs,
      videoAssets: projects.videoAssets,
      audioAssets: projects.audioAssets,
    })
    .from(projects)
    .where(eq(projects.id, id));

  if (!project) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(project);
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid body" }, { status: 400 });

  const allowed: Record<string, unknown> = {};
  if (body.characterSheets !== undefined) allowed.characterSheets = body.characterSheets;
  if (body.characterRefs    !== undefined) allowed.characterRefs    = body.characterRefs;

  // Title edit: update flat column + patch arc.title inside JSONB atomically
  if (body.title !== undefined) {
    const title = String(body.title).trim();
    if (!title) return NextResponse.json({ error: "title empty" }, { status: 400 });
    allowed.title = title;
    // Load current arc to patch title inside it
    const [row] = await db.select({ arc: projects.arc }).from(projects).where(eq(projects.id, id));
    if (row?.arc) {
      const arc = row.arc as Record<string, unknown>;
      allowed.arc = { ...arc, title };
    }
  }

  if (Object.keys(allowed).length === 0)
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });

  await db.update(projects).set(allowed as never).where(eq(projects.id, id));
  return NextResponse.json({ ok: true });
}
