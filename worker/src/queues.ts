import { Queue } from "bullmq";
import IORedis from "ioredis";
import type { Brief, Arc, BeatSheet, CharVoiceProfile, EpisodeScript } from "@snapdrama/mastra-pipeline";

export const connection = new IORedis(process.env.REDIS_URL ?? "redis://localhost:6379", {
  maxRetriesPerRequest: null,
});

// ── Job types ─────────────────────────────────────────────────────────────────

export type PipelineJobType = "full" | "story" | "script" | "critic" | "media" | "inject-arc" | "inject-beats" | "inject-voices" | "save-manual" | "browser-image-gen";

export interface PipelineJobData {
  type: PipelineJobType;
  brief: Brief;
  // Pre-computed arc from external source (e.g. ChatGPT) — used by inject-arc / inject-beats
  arc?: Arc;
  // Pre-computed beat sheets from external source — used by inject-beats / inject-voices
  beatSheets?: BeatSheet[];
  // Pre-computed voice profiles from external source — used by inject-voices / save-manual
  voiceProfiles?: CharVoiceProfile[];
  // Pre-computed scripts from external source — used by save-manual
  scripts?: EpisodeScript[];
  // For stages that need upstream output passed in directly (not re-run from scratch)
  bibleId?: string;
  scriptPackageId?: string;
  criticReportId?: string;
  // For browser-image-gen
  projectId?: string;
  episodes?: number[];
  tasks?: { ep: number; beat: number }[];
  characterRefs?: Record<string, string>;
}

export interface PipelineJobResult {
  type: PipelineJobType;
  status: "success" | "failed";
  outputId?: string;    // DB record ID of persisted output
  manifestUrl?: string; // R2 manifest URL (media stage)
  error?: string;
}

// ── Queues ────────────────────────────────────────────────────────────────────

export const pipelineQueue = new Queue<PipelineJobData, PipelineJobResult>(
  "pipeline",
  {
    connection,
    defaultJobOptions: {
      attempts: 1,
      removeOnComplete: { count: 100 },
      removeOnFail: { count: 200 },
    },
  },
);
