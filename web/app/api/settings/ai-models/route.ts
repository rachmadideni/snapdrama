import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { aiModels } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category");

  const rows = category
    ? await db.select().from(aiModels).where(eq(aiModels.category, category)).orderBy(aiModels.label)
    : await db.select().from(aiModels).orderBy(aiModels.category, aiModels.label);

  // Group by category for convenience
  const grouped = rows.reduce<Record<string, typeof rows>>((acc, m) => {
    (acc[m.category] ??= []).push(m);
    return acc;
  }, {});

  return NextResponse.json({ models: rows, grouped });
}
