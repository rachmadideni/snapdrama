import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { providerModels } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const { enabled } = await req.json() as { enabled: boolean };

  const [updated] = await db
    .update(providerModels)
    .set({ enabled })
    .where(eq(providerModels.id, id))
    .returning();

  if (!updated) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(updated);
}
