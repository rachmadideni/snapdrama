import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characterRefPacks } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; packId: string }> },
) {
  const { id: projectId, packId } = await params;
  const { referenceImageUrl } = await req.json() as { referenceImageUrl: string };

  if (!referenceImageUrl) {
    return NextResponse.json({ error: "referenceImageUrl required" }, { status: 400 });
  }

  await db
    .update(characterRefPacks)
    .set({ referenceImageUrl, referenceImageHash: null })
    .where(and(eq(characterRefPacks.id, packId), eq(characterRefPacks.projectId, projectId)));

  return NextResponse.json({ referenceImageUrl });
}
