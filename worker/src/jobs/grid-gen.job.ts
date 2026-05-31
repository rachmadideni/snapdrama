import type { Job } from "bullmq";
import { createHash } from "node:crypto";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { loadCharsPendingGrid, saveReferenceGrid, insertCostEvent } from "../db.js";
import type { PipelineJobData, PipelineJobResult } from "../queues.js";

const BASE_URL = process.env.LLM_BASE_URL ?? "https://ark.ap-southeast.bytepluses.com/api/v3";
const API_KEY  = process.env.LLM_API_KEY  ?? "";
const MODEL    = process.env.IMAGE_T2I_MODEL ?? "seedream-4-5-251128";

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

const R2_BUCKET     = process.env.R2_BUCKET    ?? "snapdrama-assets";
const R2_PUBLIC_URL = process.env.R2_PUBLIC_URL ?? "https://pub-placeholder.r2.dev";

async function generateReferenceSheet(
  portraitUrl: string,
  appearancePrompt: string,
): Promise<{ url: string; costUsd: number }> {
  const prompt = [
    `Character design reference sheet. The character: ${appearancePrompt}.`,
    `Two rows in ONE single image:`,
    `TOP ROW — three full body views side by side:`,
    `LEFT = full body front facing standing straight.`,
    `CENTER = three-quarter angle from left, full body.`,
    `RIGHT = full body side profile from left.`,
    `BOTTOM ROW — three close-up face shots side by side:`,
    `LEFT FACE = neutral resting expression, front facing.`,
    `CENTER FACE = slight smile, warm expression, front facing.`,
    `RIGHT FACE = serious intense expression, slight frown, front facing.`,
    `Same character, same clothing, same face across all six panels.`,
    `Clean neutral light grey background. Fashion photography lighting.`,
    `Photorealistic, high detail, consistent appearance across all views.`,
  ].join(" ");

  const body: Record<string, unknown> = {
    model:           MODEL,
    prompt,
    response_format: "url",
    size:            "2K",
    watermark:       false,
    // I2I: use portrait as reference for face consistency
    image:                       [portraitUrl],
    sequential_image_generation: "disabled",
  };

  const res = await fetch(`${BASE_URL}/images/generations`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    // Fallback to T2I if I2I fails
    console.warn(`[grid-gen] I2I failed (${res.status}), fallback T2I`);
    const fallbackBody = { ...body };
    delete fallbackBody.image;
    delete fallbackBody.sequential_image_generation;

    const fallbackRes = await fetch(`${BASE_URL}/images/generations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${API_KEY}` },
      body: JSON.stringify(fallbackBody),
    });

    if (!fallbackRes.ok) throw new Error(`grid-gen T2I fallback failed ${fallbackRes.status}: ${text}`);
    const fallbackJson = await fallbackRes.json() as { data: { url: string }[] };
    const url = fallbackJson.data?.[0]?.url;
    if (!url) throw new Error("grid-gen: no URL in T2I fallback response");
    return { url, costUsd: 0.030 };
  }

  const json = await res.json() as { data: { url: string }[] };
  const url = json.data?.[0]?.url;
  if (!url) throw new Error("grid-gen: no URL in response");
  return { url, costUsd: 0.030 };
}

export async function processGridGenJob(
  job: Job<PipelineJobData, PipelineJobResult>,
): Promise<PipelineJobResult> {
  const { projectId } = job.data;
  if (!projectId) throw new Error("grid-gen: missing projectId");

  const chars = await loadCharsPendingGrid(projectId);

  if (!chars.length) {
    console.log(`[grid-gen] project=${projectId} no pending grids`);
    await job.updateProgress(100);
    return { type: "grid-gen", status: "success", projectId };
  }

  console.log(`[grid-gen] project=${projectId} generating reference sheets for ${chars.length} characters`);

  for (let i = 0; i < chars.length; i++) {
    const char = chars[i];
    if (!char.portraitUrl) continue;

    console.log(`[grid-gen] char=${char.characterId} generating composite reference sheet`);

    const { url: tempUrl, costUsd } = await generateReferenceSheet(
      char.portraitUrl,
      char.appearancePrompt,
    );

    // Download + upload to R2
    const fetchRes = await fetch(tempUrl);
    if (!fetchRes.ok) throw new Error(`grid frame fetch failed ${fetchRes.status}`);
    const buffer = Buffer.from(await fetchRes.arrayBuffer());

    const hash = createHash("sha256").update(buffer).digest("hex");
    const key  = `projects/${projectId}/chars/${char.characterId}/reference_grid_v${char.version}.jpg`;

    await r2.send(new PutObjectCommand({
      Bucket:      R2_BUCKET,
      Key:         key,
      Body:        buffer,
      ContentType: "image/jpeg",
    }));
    const gridUrl = `${R2_PUBLIC_URL}/${key}`;

    await saveReferenceGrid(char.id, gridUrl, hash);

    await insertCostEvent({
      projectId,
      jobId:     job.id ?? "unknown",
      stage:     "portrait",
      operation: "generate",
      provider:  "byteplus-ark",
      model:     MODEL,
      costUsd,
    });

    await job.updateProgress(Math.round(((i + 1) / chars.length) * 100));
    console.log(`[grid-gen] ✓ char=${char.characterId} reference sheet saved`);
  }

  return { type: "grid-gen", status: "success", projectId };
}
