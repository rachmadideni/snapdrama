// Configure undici (Node's fetch backend) BEFORE any module that uses fetch.
import { setGlobalDispatcher, Agent as UndiciAgent } from "undici";
setGlobalDispatcher(new UndiciAgent({
  headersTimeout: 30 * 60 * 1000,  // 30 min
  bodyTimeout:    60 * 60 * 1000,  // 60 min
  connectTimeout: 30_000,
}));

import { Worker } from "bullmq";
import { connection } from "./queues";
import { loadModelConfigs } from "./db";
import type { PipelineJobData, PipelineJobResult } from "./queues";

const CONCURRENCY = Number(process.env.WORKER_CONCURRENCY ?? 2);

async function start() {
  // Load model configs from DB and override process.env BEFORE importing mastra pipeline.
  // Providers in mastra read process.env at module evaluation time — dynamic import below
  // ensures they run after env vars are set.
  try {
    const configs = await loadModelConfigs();
    for (const { key, value } of configs) {
      if (value) process.env[key] = value;
    }
    console.log(`[worker] loaded ${configs.length} model config(s) from DB`);
  } catch (err) {
    console.warn("[worker] could not load model configs from DB — using .env defaults:", (err as Error).message);
  }

  // Dynamic import AFTER env vars are patched — mastra providers read updated values on first load.
  const { processPipelineJob } = await import("./jobs/pipeline.job.js");

  const worker = new Worker<PipelineJobData, PipelineJobResult>(
    "pipeline",
    processPipelineJob,
    {
      connection,
      concurrency: CONCURRENCY,
      lockDuration: 30 * 60 * 1000,
      lockRenewTime: 2 * 60 * 1000,
      maxStalledCount: 999,
      stalledInterval: 30 * 60 * 1000,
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

  async function shutdown() {
    console.log("[worker] shutting down…");
    await worker.close();
    await connection.quit();
    process.exit(0);
  }

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

start().catch((err) => {
  console.error("[worker] fatal startup error:", err);
  process.exit(1);
});
