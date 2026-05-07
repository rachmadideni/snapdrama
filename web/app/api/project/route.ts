import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import { BriefSchema } from "@/lib/schemas";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);

  if (body?.brief) {
    body.brief.episodes = Number(body.brief.episodes);
    body.brief.episodeLengthSec = Number(body.brief.episodeLengthSec);
  }

  const parsed = BriefSchema.safeParse(body?.brief ?? body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid brief", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const [project] = await db
    .insert(projects)
    .values({ brief: parsed.data, status: "draft" })
    .returning({ id: projects.id });

  return NextResponse.json({ projectId: project.id }, { status: 201 });
}
