import type { Job } from "bullmq";
import { createHash } from "node:crypto";
import pLimit from "p-limit";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { byteplusImageProvider } from "@snapdrama/mastra-pipeline";
import { loadCharsPendingGrid, saveGridFrameUrls, insertCostEvent } from "../db.js";
import type { PipelineJobData, PipelineJobResult } from "../queues.js";

// 9-angle character turnaround — standard reference sheet
const GRID_ANGLES = [
  { key: "front_full",    suffix: "front view, full body standing, white background" },
  { key: "front_upper",   suffix: "front view, upper body portrait, white background" },
  { key: "face_close",    suffix: "close-up face, neutral expression, white background" },
  { key: "quarter_left",  suffix: "three-quarter view from left, full body, white background" },
  { key: "profile_left",  suffix: "side profile view from left, full body, white background" },
  { key: "quarter_right", suffix: "three-quarter view from right, full body, white background" },
  { key: "profile_right", suffix: "side profile view from right, full body, white background" },
  { key: "back_full",     suffix: "rear view, full body, back facing camera, white background" },
  { key: "back_upper",    suffix: "rear view, upper body, white background" },
] as const;

const CONSISTENCY_SUFFIX =
  ", same character, consistent appearance, photorealistic, cinematic soft lighting";

// 3 concurrent SeedEdit calls — avoids rate limit while staying fast
const limit = pLimit(3);

const r2 = process.env.S3_ENDPOINT
  ? new S3Client({
      region: "auto",
      endpoint: process.env.S3_ENDPOINT,
      forcePathStyle: true,
      credentials: {
        accessKeyId:     process.env.R2_ACCESS_KEY_ID     ?? "",
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
      },
    })
  : new S3Client({
      region: "auto",
      endpoint: `https://${process.env.CF_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId:     process.env.R2_ACCESS_KEY_ID     ?? "",
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
      },
    });

const R2_BUCKET     = process.env.R2_BUCKET      ?? "snapdrama-assets";
const R2_PUBLIC_URL = process.env.R2_PUBLIC_URL   ?? "https://pub-placeholder.r2.dev";
const IMAGE_MODEL   = process.env.IMAGE_I2I_MODEL ?? "seededit-3-0-i2i-250628";

async function uploadFrame(
  buffer: Buffer,
  projectId: string,
  characterId: string,
  version: number,
  angleKey: string,
): Promise<string> {
  const key = `projects/${projectId}/chars/${characterId}/frames/v${version}_${angleKey}.jpg`;
  await r2.send(new PutObjectCommand({
    Bucket: R2_BUCKET,
    Key: key,
    Body: buffer,
    ContentType: "image/jpeg",
  }));
  return `${R2_PUBLIC_URL}/${key}`;
}

async function generateAngle(
  portraitUrl: string,
  appearancePrompt: string,
  angle: typeof GRID_ANGLES[number],
): Promise<{ url: string; costUsd: number; mode: string }> {
  const prompt = `${appearancePrompt}, ${angle.suffix}${CONSISTENCY_SUFFIX}`;

  try {
    const result = await byteplusImageProvider.generateImage({
      model: "seededit-3-0-i2i",
      prompt,
      referenceImageUrl: portraitUrl,
      size: "1K",
      guidanceScale: 5.5,
    });
    return { ...result, mode: "i2i" };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("404") || msg.includes("NotFound") || msg.includes("does not exist")) {
      console.warn(`[grid-gen] SeedEdit i2i unavailable for ${angle.key}, fallback t2i`);
      const result = await byteplusImageProvider.generateImage({
        model: "seedream-4-0",
        prompt,
        size: "1K",
      });
      return { ...result, mode: "t2i-fallback" };
    }
    throw err;
  }
}

export async function processGridGenJob(
  job: Job<PipelineJobData, PipelineJobResult>,
): Promise<PipelineJobResult> {
  const { projectId } = job.data;
  if (!projectId) throw new Error("grid-gen: missing projectId");

  const chars = await loadCharsPendingGrid(projectId);

  if (!chars.length) {
    console.log(`[grid-gen] project=${projectId} no pending grids (portrait required first)`);
    await job.updateProgress(100);
    return { type: "grid-gen", status: "success", projectId };
  }

  console.log(`[grid-gen] project=${projectId} generating grids for ${chars.length} characters`);

  const totalSteps = chars.length * GRID_ANGLES.length;
  let completedSteps = 0;

  for (const char of chars) {
    if (!char.portraitUrl) continue;

    console.log(`[grid-gen] char=${char.characterId} generating ${GRID_ANGLES.length} angles`);

    // Run 9 angle calls with concurrency limit 3
    const angleResults = await Promise.all(
      GRID_ANGLES.map((angle) =>
        limit(async () => {
          const { url: tempUrl, costUsd, mode } = await generateAngle(
            char.portraitUrl!,
            char.appearancePrompt,
            angle,
          );

          const res = await fetch(tempUrl);
          if (!res.ok) throw new Error(`grid frame fetch failed ${res.status}: ${angle.key}`);
          const buffer = Buffer.from(await res.arrayBuffer());

          const r2Url = await uploadFrame(buffer, projectId, char.characterId, char.version, angle.key);

          await insertCostEvent({
            projectId,
            jobId:     job.id ?? "unknown",
            stage:     "portrait",
            operation: "generate",
            provider:  "byteplus-ark",
            model:     mode === "i2i" ? IMAGE_MODEL : (process.env.IMAGE_T2I_MODEL ?? "seedream-4-0-250828"),
            costUsd,
          });

          completedSteps++;
          await job.updateProgress(Math.round((completedSteps / totalSteps) * 100));
          console.log(`[grid-gen] ✓ char=${char.characterId} angle=${angle.key} mode=${mode}`);

          return { key: angle.key, url: r2Url, buffer };
        }),
      ),
    );

    // Build frame URL map + compute hash from all frame buffers combined
    const frameUrls: Record<string, string> = {};
    const hashSource = Buffer.concat(angleResults.map((r) => r.buffer));
    const gridHash = createHash("sha256").update(hashSource).digest("hex");

    for (const { key, url } of angleResults) {
      frameUrls[key] = url;
    }

    await saveGridFrameUrls(char.id, frameUrls, gridHash);
    console.log(`[grid-gen] ✓ char=${char.characterId} grid saved hash=${gridHash.slice(0, 8)}`);
  }

  return { type: "grid-gen", status: "success", projectId };
}
