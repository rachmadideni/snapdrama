import type { Job } from "bullmq";
import { createHash } from "node:crypto";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { byteplusImageProvider } from "@snapdrama/mastra-pipeline";
import { loadCharacterRefPacks, savePortraitUrl, insertCostEvent } from "../db.js";
import type { PipelineJobData, PipelineJobResult } from "../queues.js";

// t2i: pure text-to-image
const PORTRAIT_SUFFIX_T2I =
  ", character portrait, front-facing, photorealistic, cinematic soft lighting, high detail, white background";

// i2i: preserves face from reference photo, stylizes to match appearance prompt
const PORTRAIT_SUFFIX_I2I =
  ", same face as reference, character portrait, front-facing, photorealistic, cinematic soft lighting, high detail, white background";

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
const IMAGE_T2I_MODEL = process.env.IMAGE_T2I_MODEL ?? "seedream-4-0-250828";
const IMAGE_I2I_MODEL = process.env.IMAGE_I2I_MODEL ?? "seededit-3-0-i2i-250628";

async function downloadAndUpload(
  sourceUrl: string,
  projectId: string,
  characterId: string,
  version: number,
): Promise<{ r2Url: string; sha256: string }> {
  const res = await fetch(sourceUrl);
  if (!res.ok) throw new Error(`portrait fetch failed ${res.status}: ${sourceUrl}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  const sha256 = createHash("sha256").update(buffer).digest("hex");
  const key = `projects/${projectId}/chars/${characterId}/portrait_v${version}.jpg`;
  await r2.send(new PutObjectCommand({
    Bucket: R2_BUCKET,
    Key: key,
    Body: buffer,
    ContentType: "image/jpeg",
  }));
  return { r2Url: `${R2_PUBLIC_URL}/${key}`, sha256 };
}

export async function processPortraitGenJob(
  job: Job<PipelineJobData, PipelineJobResult>,
): Promise<PipelineJobResult> {
  const { projectId } = job.data;
  if (!projectId) throw new Error("portrait-gen: missing projectId");

  const chars = await loadCharacterRefPacks(projectId);
  const pending = chars.filter((c) => !c.portraitUrl && c.appearancePrompt);

  if (!pending.length) {
    console.log(`[portrait-gen] project=${projectId} no pending portraits (all done or no appearancePrompt)`);
    await job.updateProgress(100);
    return { type: "portrait-gen", status: "success", projectId };
  }

  console.log(`[portrait-gen] project=${projectId} generating ${pending.length} portraits`);

  for (let i = 0; i < pending.length; i++) {
    const char = pending[i];

    let tempUrl: string;
    let costUsd: number;
    let actualMode: string;

    if (char.referenceImageUrl) {
      try {
        const result = await byteplusImageProvider.generateImage({
          model: "seededit-3-0-i2i",
          prompt: `${char.appearancePrompt}${PORTRAIT_SUFFIX_I2I}`,
          referenceImageUrl: char.referenceImageUrl,
          size: "1K",
          guidanceScale: 6.5,
        });
        tempUrl = result.url;
        costUsd = result.costUsd;
        actualMode = "i2i";
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes("404") || msg.includes("NotFound") || msg.includes("does not exist")) {
          console.warn(`[portrait-gen] SeedEdit i2i unavailable, falling back to t2i: ${msg}`);
          const result = await byteplusImageProvider.generateImage({
            model: "seedream-4-0",
            prompt: `${char.appearancePrompt}${PORTRAIT_SUFFIX_T2I}`,
            size: "2K",
          });
          tempUrl = result.url;
          costUsd = result.costUsd;
          actualMode = "t2i-fallback";
        } else {
          throw err;
        }
      }
    } else {
      const result = await byteplusImageProvider.generateImage({
        model: "seedream-4-0",
        prompt: `${char.appearancePrompt}${PORTRAIT_SUFFIX_T2I}`,
        size: "2K",
      });
      tempUrl = result.url;
      costUsd = result.costUsd;
      actualMode = "t2i";
    }

    console.log(`[portrait-gen] char=${char.characterId} mode=${actualMode}`);

    const { r2Url, sha256 } = await downloadAndUpload(
      tempUrl,
      projectId,
      char.characterId,
      char.version,
    );

    await savePortraitUrl(char.id, r2Url, sha256);

    await insertCostEvent({
      projectId,
      jobId:     job.id ?? "unknown",
      stage:     "portrait",
      operation: "generate",
      provider:  "byteplus-ark",
      model:     actualMode === "i2i" ? IMAGE_I2I_MODEL : IMAGE_T2I_MODEL,
      costUsd,
    });

    await job.updateProgress(Math.round(((i + 1) / pending.length) * 100));
    console.log(`[portrait-gen] ✓ char=${char.characterId} url=${r2Url}`);
  }

  return { type: "portrait-gen", status: "success", projectId };
}
