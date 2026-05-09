import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characterRefPacks } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export async function PATCH(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; packId: string }> },
) {
  const { packId } = await params;

  await db
    .update(characterRefPacks)
    .set({ approved: true })
    .where(eq(characterRefPacks.id, packId));

  return NextResponse.json({ ok: true });
}
