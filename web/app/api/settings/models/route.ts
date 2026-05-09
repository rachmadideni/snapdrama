import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { modelConfigs } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";

export async function GET() {
  const rows = await db.select().from(modelConfigs).orderBy(modelConfigs.category, modelConfigs.key);
  return NextResponse.json({ configs: rows });
}

const UpdateSchema = z.array(
  z.object({
    key: z.string().min(1),
    value: z.string().min(1),
  })
);

export async function PUT(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = UpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload", issues: parsed.error.issues }, { status: 400 });
  }

  await db.transaction(async (tx) => {
    for (const { key, value } of parsed.data) {
      await tx
        .update(modelConfigs)
        .set({ value, updatedAt: new Date() })
        .where(eq(modelConfigs.key, key));
    }
  });

  return NextResponse.json({ ok: true });
}
