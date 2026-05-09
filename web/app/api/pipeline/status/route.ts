import { NextRequest, NextResponse } from "next/server";
import { pipelineQueue } from "@/lib/queue";
import { createDb, projects } from "@snapdrama/db";
import { eq } from "drizzle-orm";

const DB_TERMINAL = new Set(["story_done", "script_done", "critic_done", "media_done"]);

export async function GET(req: NextRequest) {
  const jobId = req.nextUrl.searchParams.get("jobId");

  if (!jobId) {
    return NextResponse.json({ error: "jobId required" }, { status: 400 });
  }

  const job = await pipelineQueue.getJob(jobId);

  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  const state = await job.getState();
  const progress = (job.progress as number) ?? 0;
  const projectId = (job.data?.projectId as string | undefined) ?? null;

  // Check DB project status — detects "worker wrote DB then died before returning to BullMQ"
  let dbStatus: string | null = null;
  if (projectId && process.env.DATABASE_URL) {
    try {
      const db = createDb(process.env.DATABASE_URL);
      const rows = await db.select({ status: projects.status })
        .from(projects)
        .where(eq(projects.id, projectId))
        .limit(1);
      dbStatus = rows[0]?.status ?? null;
    } catch { /* non-fatal — DB unavailable */ }
  }

  return NextResponse.json({
    jobId,
    projectId,
    state,
    progress,
    dbStatus,                                            // e.g. "script_done"
    dbCompleted: dbStatus ? DB_TERMINAL.has(dbStatus) : false,
    result: state === "completed" ? job.returnvalue : null,
    failedReason: state === "failed" ? job.failedReason : null,
  });
}
