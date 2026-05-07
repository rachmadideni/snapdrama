import type { Job } from "bullmq";
import pLimit from "p-limit";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq } from "drizzle-orm";
import postgres from "postgres";
import type { PipelineJobData, PipelineJobResult } from "../queues.js";
import { fluxT2I } from "../tools/pixazo.client.js";

const CONCURRENCY = Number(process.env.BROWSER_CONCURRENCY ?? "3");

// ── DB ────────────────────────────────────────────────────────────────────────

const pg = postgres(process.env.DATABASE_URL!);
const db = drizzle(pg);

import { pgTable, uuid, jsonb } from "drizzle-orm/pg-core";
const projects = pgTable("projects", {
  id: uuid("id").primaryKey(),
  beatSheets: jsonb("beat_sheets"),
  imageAssets: jsonb("image_assets"),
  characterRefs: jsonb("character_refs"),
});

// ── S3 / MinIO ────────────────────────────────────────────────────────────────

const s3 = new S3Client({
  region: "auto",
  endpoint: process.env.S3_ENDPOINT!,
  forcePathStyle: true,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
});

// ── Types ─────────────────────────────────────────────────────────────────────

interface ImageTask {
  episodeIndex: number;
  beatIndex: number;
  prompt: string;
  r2Key: string;
}

interface BeatSheet {
  episodeIndex: number;
  beats: Array<{
    description: string;
    characters?: string[];
    location?: string;
  }>;
}

// ── Prompt builder ────────────────────────────────────────────────────────────

function buildImagePrompt(beat: BeatSheet["beats"][number]): string {
  const parts: string[] = [beat.description];
  if (beat.characters?.length) parts.push(`Characters: ${beat.characters.join(", ")}`);
  if (beat.location) parts.push(`Location: ${beat.location}`);
  parts.push("Style: cinematic, 9:16 vertical, dramatic lighting, photorealistic");
  return parts.join("\n");
}

// ── Upload to MinIO ───────────────────────────────────────────────────────────

async function uploadToMinIO(imageUrl: string, r2Key: string): Promise<string> {
  const res = await fetch(imageUrl);
  if (!res.ok) throw new Error(`Failed to fetch image: ${res.status}`);
  const buffer = Buffer.from(await res.arrayBuffer());

  await s3.send(new PutObjectCommand({
    Bucket: process.env.R2_BUCKET!,
    Key: r2Key,
    Body: buffer,
    ContentType: "image/jpeg",
  }));

  return `${process.env.R2_PUBLIC_URL}/${r2Key}`;
}

// ── Main job handler ───────────────────────────────────────────────────────────

export async function processBrowserImageJob(
  job: Job<PipelineJobData, PipelineJobResult>,
): Promise<PipelineJobResult> {
  const { projectId, episodes, tasks: specificTasks, characterRefs } = job.data;
  if (!projectId) throw new Error("browser-image-gen: missing projectId");
  if (!episodes?.length && !specificTasks?.length) throw new Error("browser-image-gen: missing episodes or tasks");
  if (!process.env.PIXAZO_API_KEY) throw new Error("PIXAZO_API_KEY not set");

  const [project] = await db
    .select({ beatSheets: projects.beatSheets, imageAssets: projects.imageAssets })
    .from(projects)
    .where(eq(projects.id, projectId));

  if (!project) throw new Error(`Project ${projectId} not found`);
  const beatSheets = project.beatSheets as BeatSheet[];
  if (!beatSheets?.length) throw new Error("Project has no beat sheets");

  // Build tasks — either specific beats or full episodes
  const tasks: ImageTask[] = [];
  if (specificTasks?.length) {
    // Selective regeneration
    for (const { ep, beat } of specificTasks) {
      const epData = beatSheets.find((b) => b.episodeIndex === ep);
      if (!epData?.beats[beat]) { console.warn(`[pixazo-img] ep${ep} beat${beat} not found, skipping`); continue; }
      tasks.push({
        episodeIndex: ep,
        beatIndex: beat,
        prompt: buildImagePrompt(epData.beats[beat]),
        r2Key: `projects/${projectId}/ep${ep}/beat${beat}.jpg`,
      });
    }
  } else {
    for (const epIdx of episodes!) {
      const ep = beatSheets.find((b) => b.episodeIndex === epIdx);
      if (!ep) { console.warn(`[pixazo-img] ep${epIdx} not found, skipping`); continue; }
      ep.beats.forEach((beat, beatIdx) => {
        tasks.push({
          episodeIndex: epIdx,
          beatIndex: beatIdx,
          prompt: buildImagePrompt(beat),
          r2Key: `projects/${projectId}/ep${epIdx}/beat${beatIdx}.jpg`,
        });
      });
    }
  }

  // Persist characterRefs to DB if provided
  if (characterRefs && Object.keys(characterRefs).length > 0) {
    await db.update(projects).set({ characterRefs } as Record<string, unknown>).where(eq(projects.id, projectId));
  }

  if (!tasks.length) throw new Error("No valid tasks");
  console.log(`[pixazo-img] ${tasks.length} tasks, concurrency=${CONCURRENCY}`);

  const limit = pLimit(CONCURRENCY);
  let completed = 0;
  const imageAssets: Record<number, Record<number, { url: string; r2Key: string; generatedAt: string }>> =
    (project.imageAssets as typeof imageAssets) ?? {};

  try {
    await Promise.all(
      tasks.map((task) =>
        limit(async () => {
          const cdnUrl = await fluxT2I({ prompt: task.prompt });
          // Store Pixazo CDN URL directly — skip MinIO re-upload
          // (ISP SSL interception blocks server-side CDN fetch)
          if (!imageAssets[task.episodeIndex]) imageAssets[task.episodeIndex] = {};
          imageAssets[task.episodeIndex][task.beatIndex] = {
            url: cdnUrl,
            r2Key: task.r2Key,
            generatedAt: new Date().toISOString(),
          };

          await db.update(projects).set({ imageAssets }).where(eq(projects.id, projectId));

          completed++;
          await job.updateProgress(Math.round((completed / tasks.length) * 100));
          console.log(`[pixazo-img] ✓ ep${task.episodeIndex} beat${task.beatIndex}`);
          // Rate limit guard: 3s between requests
          await new Promise((r) => setTimeout(r, 3_000));
        }),
      ),
    );
  } finally {
    // pg connection stays open — worker is long-lived, pool shared across jobs
  }

  console.log(`[pixazo-img] Done — ${completed}/${tasks.length} images`);
  return { type: "browser-image-gen", status: "success", outputId: projectId };
}
