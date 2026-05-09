import { Queue } from "bullmq";
import IORedis from "ioredis";
import type { Brief, Arc, BeatSheet, CharVoiceProfile, EpisodeScript } from "@snapdrama/mastra-pipeline";

export const connection = new IORedis(process.env.REDIS_URL ?? "redis://localhost:6379", {
  maxRetriesPerRequest: null,
});

// ── Job types ─────────────────────────────────────────────────────────────────

export type PipelineJobType =
  | "full" | "story" | "script" | "critic" | "media"
  | "inject-arc" | "inject-beats" | "inject-voices" | "save-manual"
  | "browser-image-gen"
  | "portrait-gen"
  | "grid-gen";

export interface PipelineJobData {
  type: PipelineJobType;
  brief: Brief;
  arc?: Arc;
  beatSheets?: BeatSheet[];
  voiceProfiles?: CharVoiceProfile[];
  scripts?: EpisodeScript[];
  bibleId?: string;
  scriptPackageId?: string;
  criticReportId?: string;
  projectId: string;          // always present — created by pipeline/start API
  episodes?: number[];
  tasks?: { ep: number; beat: number }[];
  characterRefs?: Record<string, string>;
}

export interface PipelineJobResult {
  type: PipelineJobType;
  status: "success" | "failed";
  projectId?: string;
  outputId?: string;
  manifestUrl?: string;
  error?: string;
  bible?: { arc?: Record<string, unknown> }; // for generating-view LIVE PREVIEW
}

// ── Media job types ───────────────────────────────────────────────────────────

export interface MediaImageJobData {
  projectId: string;
  clipId: string;
  model: "seedream-4-0" | "seededit-3-0-i2i";
  prompt: string;
  referenceImageUrl?: string;
  size?: "1K" | "2K" | "adaptive";
}

export interface MediaImageJobResult {
  clipId: string;
  imageUrl: string;
  costUsd: number;
}

export interface MediaVideoJobData {
  projectId: string;
  clipId: string;
  imageUrl: string;
  textPrompt: string;
  durationSec: number;
  cameraFixed?: boolean;
}

export interface MediaVideoJobResult {
  clipId: string;
  videoUrl: string;
  durationMs: number;
  costUsd: number;
}

export interface MediaAudioJobData {
  projectId: string;
  episodeNum: number;
  voiceId: string;
  text: string;
  characterId: string;
}

export interface MediaAudioJobResult {
  episodeNum: number;
  characterId: string;
  audioUrl: string;
  durationMs: number;
  costUsd: number;
}

// ── Queues ────────────────────────────────────────────────────────────────────

const DEFAULT_OPTS = {
  attempts: 3,
  backoff: { type: "exponential" as const, delay: 5000 },
  removeOnComplete: { count: 100 },
  removeOnFail: { count: 200 },
};

export const pipelineQueue = new Queue<PipelineJobData, PipelineJobResult>(
  "pipeline",
  { connection, defaultJobOptions: { ...DEFAULT_OPTS, attempts: 1 } },
);

export const mediaImageQueue = new Queue<MediaImageJobData, MediaImageJobResult>(
  "media-image",
  { connection, defaultJobOptions: DEFAULT_OPTS },
);

export const mediaVideoQueue = new Queue<MediaVideoJobData, MediaVideoJobResult>(
  "media-video",
  {
    connection,
    defaultJobOptions: {
      ...DEFAULT_OPTS,
      attempts: 1, // video gen expensive — don't auto-retry
    },
  },
);

export const mediaAudioQueue = new Queue<MediaAudioJobData, MediaAudioJobResult>(
  "media-audio",
  { connection, defaultJobOptions: DEFAULT_OPTS },
);
