import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characterRefPacks } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; packId: string }> },
) {
  const { id: projectId, packId } = await params;

  await db
    .update(characterRefPacks)
    .set({ portraitUrl: null, portraitHash: null, approved: false })
    .where(and(eq(characterRefPacks.id, packId), eq(characterRefPacks.projectId, projectId)));

  return NextResponse.json({ ok: true });
}
