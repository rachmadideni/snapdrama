import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { cfAiRunBinary } from "../cloudflare/cf-ai.js";

const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.CF_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId:     process.env.R2_ACCESS_KEY_ID     ?? "",
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
  },
});

export async function synthesizeCF(
  text: string,
  voiceId?: string,
): Promise<{ url: string; durationMs: number }> {
  const cfModel = process.env.CF_TTS_MODEL ?? "@cf/openai/aura-2-en";
  const body: Record<string, unknown> = { text };
  if (voiceId) body.voice = voiceId;

  const audio = await cfAiRunBinary(cfModel, body);
  const key = `audio/cf-tts-${randomUUID()}.mp3`;

  await r2.send(new PutObjectCommand({
    Bucket:      process.env.R2_BUCKET ?? "snapdrama-assets",
    Key:         key,
    Body:        Buffer.from(audio),
    ContentType: "audio/mpeg",
  }));

  const durationMs = Math.round((text.split(" ").length / 2.5) * 1000);
  return { url: `${process.env.R2_PUBLIC_URL ?? ""}/${key}`, durationMs };
}
