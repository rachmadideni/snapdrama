import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { characterRefPacks } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { uploadBuffer as minioUploadBuffer } from "@/lib/minio";

async function storeRefPhoto(
  buffer: Buffer,
  contentType: string,
  projectId: string,
  packId: string,
): Promise<{ url: string; hash: string }> {
  const ext = contentType.includes("png") ? "png" : contentType.includes("webp") ? "webp" : "jpg";
  const key = `projects/${projectId}/chars/ref-photos/${packId}.${ext}`;
  const url = await minioUploadBuffer(buffer, contentType, key);
  const hash = createHash("sha256").update(buffer).digest("hex");
  return { url, hash };
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; packId: string }> },
) {
  try {
    const { id: projectId, packId } = await params;

    // Verify pack belongs to project
    const [pack] = await db
      .select({ id: characterRefPacks.id })
      .from(characterRefPacks)
      .where(and(eq(characterRefPacks.id, packId), eq(characterRefPacks.projectId, projectId)));

    if (!pack) return NextResponse.json({ error: "Not found" }, { status: 404 });

    let buffer: Buffer;
    let contentType: string;

    const ct = req.headers.get("content-type") ?? "";

    if (ct.startsWith("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file") as File | null;
      if (!file) return NextResponse.json({ error: "No file in form data" }, { status: 400 });

      const allowed = ["image/jpeg", "image/png", "image/webp"];
      if (!allowed.includes(file.type))
        return NextResponse.json({ error: "Only jpg/png/webp accepted" }, { status: 400 });

      if (file.size > 10 * 1024 * 1024)
        return NextResponse.json({ error: "File too large (max 10MB)" }, { status: 400 });

      buffer = Buffer.from(await file.arrayBuffer());
      contentType = file.type;
    } else {
      const body = await req.json().catch(() => null);
      if (!body?.url) return NextResponse.json({ error: "Provide multipart file or { url }" }, { status: 400 });

      const fetchRes = await fetch(body.url);
      if (!fetchRes.ok) return NextResponse.json({ error: `Failed to fetch URL: ${fetchRes.status}` }, { status: 400 });

      const rawCt = fetchRes.headers.get("content-type") ?? "image/jpeg";
      contentType = rawCt.split(";")[0].trim();
      buffer = Buffer.from(await fetchRes.arrayBuffer());
    }

    const { url, hash } = await storeRefPhoto(buffer, contentType, projectId, packId);

    await db
      .update(characterRefPacks)
      .set({ referenceImageUrl: url, referenceImageHash: hash })
      .where(eq(characterRefPacks.id, packId));

    return NextResponse.json({ referenceImageUrl: url });
  } catch (err) {
    console.error("[upload-ref] error:", err);
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

// Clear reference photo
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; packId: string }> },
) {
  const { id: projectId, packId } = await params;

  const [pack] = await db
    .select({ id: characterRefPacks.id })
    .from(characterRefPacks)
    .where(and(eq(characterRefPacks.id, packId), eq(characterRefPacks.projectId, projectId)));

  if (!pack) return NextResponse.json({ error: "Not found" }, { status: 404 });

  await db
    .update(characterRefPacks)
    .set({ referenceImageUrl: null, referenceImageHash: null })
    .where(eq(characterRefPacks.id, packId));

  return NextResponse.json({ ok: true });
}
