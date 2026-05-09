import { NextRequest } from "next/server";
import { pipelineQueue } from "@/lib/queue";

// SSE endpoint — stream job progress to frontend.
// Client: new EventSource("/api/stream?jobId=xxx")
export async function GET(req: NextRequest) {
  const jobId = req.nextUrl.searchParams.get("jobId");

  if (!jobId) {
    return new Response("jobId required", { status: 400 });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let closed = false;

      const close = () => {
        if (!closed) {
          closed = true;
          controller.close();
        }
      };

      const send = (data: object) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        } catch {
          closed = true;
        }
      };

      let timeout: ReturnType<typeof setTimeout>;

      const poll = async () => {
        if (closed) return;

        const job = await pipelineQueue.getJob(jobId).catch(() => null);
        if (!job) {
          send({ type: "error", message: "Job not found" });
          close();
          return;
        }

        const state = await job.getState();
        const raw = job.progress;
        const progress = typeof raw === "number" ? raw : (raw as { pct?: number })?.pct ?? 0;
        const traces   = typeof raw === "object" && raw ? (raw as { traces?: unknown[] }).traces ?? [] : [];

        send({ type: "progress", jobId, state, progress, traces });

        if (state === "completed") {
          send({
            type: "completed",
            result: job.returnvalue,
            brief: job.data?.brief,
            projectId: job.data?.projectId,
          });
          close();
          return;
        }

        if (state === "failed") {
          send({ type: "failed", reason: job.failedReason });
          close();
          return;
        }

        if (!closed) timeout = setTimeout(poll, 2000);
      };

      await poll();

      return () => {
        closed = true;
        clearTimeout(timeout);
      };
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}
