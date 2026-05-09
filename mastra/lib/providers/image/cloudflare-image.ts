/**
 * Cloudflare Workers AI image provider.
 *
 * T2I model: @cf/black-forest-labs/flux-1-schnell  (fast, free tier)
 * I2I model: @cf/runwayml/stable-diffusion-v1-5-img2img
 *
 * CF image APIs return raw binary (PNG), not JSON with URLs.
 * After generation, images are uploaded to R2 to produce a stable URL.
 *
 * Required env vars:
 *   CF_ACCOUNT_ID   — already used for R2
 *   CF_AI_TOKEN     — Workers AI API token (separate from R2 keys)
 *   R2_BUCKET / R2_PUBLIC_URL / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY — for upload
 */

import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { createHash } from "node:crypto";
import type { ImageProvider } from "../types.js";

// ── R2 upload helper (local to provider — avoids circular import with tools) ──

const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.CF_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId:     process.env.R2_ACCESS_KEY_ID     ?? "",
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
  },
});

async function uploadBinaryToR2(imageBuffer: Buffer, prefix = "cf-gen"): Promise<string> {
  const hash = createHash("md5").update(imageBuffer).digest("hex").slice(0, 12);
  const key  = `images/${prefix}-${hash}.png`;
  await r2.send(new PutObjectCommand({
    Bucket:      process.env.R2_BUCKET ?? "snapdrama-assets",
    Key:         key,
    Body:        imageBuffer,
    ContentType: "image/png",
  }));
  return `${process.env.R2_PUBLIC_URL ?? ""}/${key}`;
}

// ── Model IDs ─────────────────────────────────────────────────────────────────

const CF_T2I_MODEL = process.env.CF_T2I_MODEL ?? "@cf/black-forest-labs/flux-1-schnell";
const CF_I2I_MODEL = process.env.CF_I2I_MODEL ?? "@cf/runwayml/stable-diffusion-v1-5-img2img";

// Cost per image (approximate — CF bills in neurons, ~$0.011/1k neurons)
// Flux-schnell ≈ 80 neurons → ~$0.0009/image
// SD img2img   ≈ 300 neurons → ~$0.003/image
const COST_T2I = 0.001;
const COST_I2I = 0.003;

// ── Image-to-float-array conversion (required by CF SD img2img) ───────────────
// CF img2img expects: { image: number[] }  where values are 0-255 uint8 RGB pixels.
// We fetch the reference image and convert its raw bytes to a JS number array.

async function imageUrlToFloatArray(url: string): Promise<number[]> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`CF provider: failed to fetch reference image ${url}`);
  const buffer = await res.arrayBuffer();
  // CF expects raw pixel bytes as an array — send the raw file bytes as numbers.
  // SD v1.5 img2img docs say: array of ints (0-255), the raw image file bytes.
  return Array.from(new Uint8Array(buffer));
}

// ── Provider ─────────────────────────────────────────────────────────────────

export class CloudflareImageProvider implements ImageProvider {
  private readonly accountId = process.env.CF_ACCOUNT_ID ?? "";
  private readonly token     = process.env.CF_AI_TOKEN   ?? "";

  private cfUrl(model: string) {
    return `https://api.cloudflare.com/client/v4/accounts/${this.accountId}/ai/run/${model}`;
  }

  async generateImage(req: {
    model: string;
    prompt: string;
    referenceImageUrl?: string;
    seed?: number;
  }): Promise<{ url: string; costUsd: number }> {
    if (!this.accountId) throw new Error("CF_ACCOUNT_ID not set");
    if (!this.token)     throw new Error("CF_AI_TOKEN not set");

    const isI2I = !!req.referenceImageUrl;
    const model = isI2I ? CF_I2I_MODEL : CF_T2I_MODEL;

    const body: Record<string, unknown> = {
      prompt:    req.prompt,
      num_steps: isI2I ? 20 : 4, // Flux-schnell needs few steps; SD img2img needs more
    };

    if (isI2I) {
      if (!req.referenceImageUrl) throw new Error("CF I2I: referenceImageUrl required");
      body.image    = await imageUrlToFloatArray(req.referenceImageUrl);
      body.strength = 0.75; // how much to deviate from reference (0=copy, 1=ignore)
    }

    if (req.seed != null) body.seed = req.seed;

    const res = await fetch(this.cfUrl(model), {
      method:  "POST",
      headers: {
        "Authorization": `Bearer ${this.token}`,
        "Content-Type":  "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`CF image gen failed ${res.status}: ${text}`);
    }

    // CF returns raw binary PNG — upload to R2 to produce a URL
    const arrayBuf = await res.arrayBuffer();
    const imageBuffer = Buffer.from(arrayBuf);
    const url = await uploadBinaryToR2(imageBuffer, isI2I ? "cf-i2i" : "cf-t2i");

    return { url, costUsd: isI2I ? COST_I2I : COST_T2I };
  }
}

export const cloudflareImageProvider = new CloudflareImageProvider();
