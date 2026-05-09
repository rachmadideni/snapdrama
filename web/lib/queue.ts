import { Queue } from "bullmq";
import IORedis from "ioredis";
import type { Brief } from "@snapdrama/mastra-pipeline";

export type PipelineJobType =
  | "full" | "story" | "script" | "critic" | "media"
  | "inject-arc" | "inject-beats" | "inject-voices" | "save-manual"
  | "browser-image-gen"
  | "portrait-gen"
  | "grid-gen";

export interface PipelineJobData {
  type: PipelineJobType;
  brief: Brief;
  projectId?: string; // present for all new jobs, absent for legacy inject routes
  arc?: unknown;
  beatSheets?: unknown[];
  voiceProfiles?: unknown[];
  scripts?: unknown[];
}

export interface PipelineJobResult {
  type: PipelineJobType;
  status: "success" | "failed";
  projectId?: string;
  manifestUrl?: string;
  error?: string;
  bible?: { arc?: Record<string, unknown> };
}

// Shared Redis connection for web/ API routes.
// Same Redis instance as worker/ — allows job status queries.
const getConnection = () =>
  new IORedis(process.env.REDIS_URL ?? "redis://localhost:6379", {
    maxRetriesPerRequest: null,
  });

export const pipelineQueue = new Queue<PipelineJobData, PipelineJobResult>(
  "pipeline",
  {
    connection: getConnection(),
    defaultJobOptions: {
      attempts: 1,           // no auto-retry (stall fix is in worker)
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 200 },
    },
  },
);
