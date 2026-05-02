import { NextRequest, NextResponse } from "next/server";
import { pipelineQueue } from "@/lib/queue";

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
  const progress = job.progress as number ?? 0;

  return NextResponse.json({
    jobId,
    state,           // "waiting" | "active" | "completed" | "failed" | "delayed"
    progress,        // 0–100
    result: state === "completed" ? job.returnvalue : null,
    failedReason: state === "failed" ? job.failedReason : null,
  });
}
