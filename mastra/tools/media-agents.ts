import { createTool } from "@mastra/core/tools";
import { z } from "zod";
import { createHash } from "node:crypto";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { GeneratedFrameSchema, LineTimingSchema } from "../schemas";
import { byteplusImageProvider } from "../lib/providers/index.js";

// ── Cloudflare R2 client (S3-compatible, zero egress fees) ────────────────────
// Required env vars:
//   CF_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY
//   R2_BUCKET (default: snapdrama-assets)
//   R2_PUBLIC_URL — after enabling public bucket in CF dashboard
//     e.g. https://pub-<token>.r2.dev  OR  https://assets.yourdomain.com

const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.CF_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
  },
});

const R2_BUCKET = process.env.R2_BUCKET ?? "snapdrama-assets";
const R2_PUBLIC_URL = process.env.R2_PUBLIC_URL ?? "https://pub-placeholder.r2.dev";

export async function uploadToR2(key: string, body: Buffer | string, contentType: string): Promise<string> {
  await r2.send(new PutObjectCommand({
    Bucket: R2_BUCKET,
    Key: key,
    Body: typeof body === "string" ? Buffer.from(body, "utf-8") : body,
    ContentType: contentType,
  }));
  return `${R2_PUBLIC_URL}/${key}`;
}

// ── Image generation (BytePlus Seedream-4) ───────────────────────────────────

export const imageGenerateTool = createTool({
  id: "image-generate",
  description: "Generate a single image frame via BytePlus Seedream-4. Returns R2 URL.",
  inputSchema: z.object({
    prompt: z.string(),
    negativePrompt: z.string().default("text, watermark, blurry, low quality"),
    width: z.number().int().default(1080),
    height: z.number().int().default(1920),
    referenceImageUrl: z.string().optional(), // CharRefPack portrait → SeedEdit i2i
    seed: z.number().int().optional(),
  }),
  outputSchema: GeneratedFrameSchema.omit({ beatKind: true }),
  execute: async ({ prompt, referenceImageUrl, seed: inputSeed, width: inputWidth, height: inputHeight }) => {
    const seed = inputSeed ?? Math.floor(Math.random() * 999999);
    const widthPx = inputWidth ?? 1080;
    const heightPx = inputHeight ?? 1920;

    let tempUrl: string;
    let usedModel: string;

    try {
      if (referenceImageUrl) {
        // i2i — preserve character face from portrait
        const result = await byteplusImageProvider.generateImage({
          model: "seededit-3-0-i2i",
          prompt,
          referenceImageUrl,
          size: "1K",
          guidanceScale: 6.0,
        });
        tempUrl = result.url;
        usedModel = "seededit-3-0-i2i";
      } else {
        // t2i — text only
        const result = await byteplusImageProvider.generateImage({
          model: "seedream-4-0",
          prompt,
          size: "1K",
        });
        tempUrl = result.url;
        usedModel = "seedream-4-0";
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // i2i model unavailable → fallback t2i
      if (referenceImageUrl && (msg.includes("404") || msg.includes("NotFound") || msg.includes("does not exist"))) {
        const result = await byteplusImageProvider.generateImage({
          model: "seedream-4-0",
          prompt,
          size: "1K",
        });
        tempUrl = result.url;
        usedModel = "seedream-4-0-fallback";
      } else {
        throw err;
      }
    }

    // Download temp URL → upload to R2
    const fetchRes = await fetch(tempUrl);
    if (!fetchRes.ok) throw new Error(`Frame fetch failed ${fetchRes.status}: ${tempUrl}`);
    const buffer = Buffer.from(await fetchRes.arrayBuffer());
    const hash = createHash("sha256").update(buffer).digest("hex").slice(0, 8);
    const key = `frames/${Date.now()}_${seed}_${hash}.jpg`;
    const imageUrl = await uploadToR2(key, buffer, "image/jpeg");

    return { imageUrl, seed, model: usedModel, widthPx, heightPx };
  },
});

// ── Voice synthesis (ElevenLabs) ──────────────────────────────────────────────

export const voiceSynthTool = createTool({
  id: "voice-synth",
  description: "Synthesize one line via ElevenLabs. Returns R2 audio chunk URL + duration.",
  inputSchema: z.object({
    text: z.string(),
    speaker: z.string(),
    voiceId: z.string(),
    emotionTag: z.string().optional(),
    modelId: z.string().default("eleven_multilingual_v2"),
  }),
  outputSchema: z.object({ audioChunkUrl: z.string().url(), durationMs: z.number().int() }),
  execute: async ({ text }) => {
    // TODO: const audio = await elevenlabs.generate({ voice: voiceId, text });
    const estimatedMs = Math.round((text.split(" ").length / 2.5) * 1000);
    return {
      audioChunkUrl: `${R2_PUBLIC_URL}/voice/chunks/stub_${Date.now()}.mp3`,
      durationMs: estimatedMs,
    };
  },
});

// ── Audio stitch ──────────────────────────────────────────────────────────────

export const audioStitchTool = createTool({
  id: "audio-stitch",
  description: "Stitch ordered audio chunks into one episode track via FFmpeg. Returns R2 URL + timings.",
  inputSchema: z.object({
    episodeIndex: z.number().int(),
    chunks: z.array(z.object({
      audioChunkUrl: z.string().url(),
      durationMs: z.number().int(),
      speaker: z.string(),
      lineIndex: z.number().int(),
    })),
  }),
  outputSchema: z.object({
    audioUrl: z.string().url(),
    totalDurationMs: z.number().int(),
    lineTimings: z.array(LineTimingSchema),
  }),
  execute: async ({ episodeIndex, chunks }) => {
    // TODO: ffmpeg concat chunks → uploadToR2(`audio/ep${episodeIndex}.mp3`, ...)
    let cursor = 0;
    const lineTimings = chunks.map((c) => {
      const t = { lineIndex: c.lineIndex, speaker: c.speaker, startMs: cursor, endMs: cursor + c.durationMs };
      cursor += c.durationMs;
      return t;
    });
    return {
      audioUrl: `${R2_PUBLIC_URL}/audio/ep${episodeIndex}_${Date.now()}.mp3`,
      totalDurationMs: cursor,
      lineTimings,
    };
  },
});

// ── Video assembly (FFmpeg / Remotion) ────────────────────────────────────────

export const videoAssembleTool = createTool({
  id: "video-assemble",
  description: "Assemble images + audio + subtitles into MP4 via FFmpeg/Remotion. Returns R2 URL.",
  inputSchema: z.object({
    episodeIndex: z.number().int(),
    episodeTitle: z.string(),
    format: z.string(),
    frames: z.array(z.object({ imageUrl: z.string().url(), durationMs: z.number().int(), beatKind: z.string() })),
    audioUrl: z.string().url(),
    srtContent: z.string(),
    resolution: z.string().default("1080x1920"),
  }),
  outputSchema: z.object({
    videoUrl: z.string().url(),
    thumbnailUrl: z.string().url(),
    durationSec: z.number(),
    sizeBytes: z.number().int(),
  }),
  execute: async ({ episodeIndex, frames }) => {
    // TODO: ffmpeg slideshow + audio + srt → uploadToR2(`videos/ep${episodeIndex}.mp4`, ...)
    const totalMs = frames.reduce((acc: number, f: { durationMs: number }) => acc + f.durationMs, 0);
    return {
      videoUrl: `${R2_PUBLIC_URL}/videos/ep${episodeIndex}_${Date.now()}.mp4`,
      thumbnailUrl: `${R2_PUBLIC_URL}/thumbs/ep${episodeIndex}_${Date.now()}.jpg`,
      durationSec: totalMs / 1000,
      sizeBytes: Math.round(totalMs * 150),
    };
  },
});

// ── R2 upload (SRT, manifest JSON, etc.) ──────────────────────────────────────

export const r2UploadTool = createTool({
  id: "r2-upload",
  description: "Upload text content (manifest.json, SRT, VTT) to Cloudflare R2. Returns public URL.",
  inputSchema: z.object({
    key: z.string(),
    content: z.string(),
    contentType: z.string().default("application/json"),
  }),
  outputSchema: z.object({ url: z.string().url() }),
  execute: async ({ key }) => {
    // TODO: real upload → uploadToR2(key, content, contentType)
    return { url: `${R2_PUBLIC_URL}/${key}` };
  },
});
