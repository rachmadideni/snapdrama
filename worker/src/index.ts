// Configure undici (Node's fetch backend) BEFORE any module that uses fetch.
// Default headers timeout is 5 min; Ollama cold start + long generation needs more.
import { setGlobalDispatcher, Agent as UndiciAgent } from "undici";
setGlobalDispatcher(new UndiciAgent({
  headersTimeout: 30 * 60 * 1000,  // 30 min
  bodyTimeout:    60 * 60 * 1000,  // 60 min
  connectTimeout: 30_000,
}));

import { Worker } from "bullmq";
import { connection } from "./queues";
import { processPipelineJob } from "./jobs/pipeline.job";
import type { PipelineJobData, PipelineJobResult } from "./queues";

const CONCURRENCY = Number(process.env.WORKER_CONCURRENCY ?? 2);

const worker = new Worker<PipelineJobData, PipelineJobResult>(
  "pipeline",
  processPipelineJob,
  {
    connection,
    concurrency: CONCURRENCY,
    lockDuration: 30 * 60 * 1000,   // 30 min lock — Ollama inference can be slow
    lockRenewTime: 2 * 60 * 1000,  // renew every 2 min
    maxStalledCount: 999,           // effectively never fail due to stalling
    stalledInterval: 30 * 60 * 1000, // check stall every 30 min
  },
);

worker.on("completed", (job, result) => {
  console.log(`[worker] ✓ job ${job.id} (${result.type}) completed`);
});

worker.on("failed", (job, err) => {
  console.error(`[worker] ✗ job ${job?.id} failed:`, err.message);
});

worker.on("error", (err) => {
  console.error("[worker] error:", err);
});

console.log(`[worker] started — concurrency=${CONCURRENCY}`);

// Graceful shutdown
async function shutdown() {
  console.log("[worker] shutting down…");
  await worker.close();
  await connection.quit();
  process.exit(0);
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
