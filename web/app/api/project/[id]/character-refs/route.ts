import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { characterRefPacks } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const packs = await db
    .select()
    .from(characterRefPacks)
    .where(eq(characterRefPacks.projectId, id));
  return NextResponse.json(packs);
}
