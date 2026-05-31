import { synthesizeElevenLabs } from "./elevenlabs-tts.js";
import { synthesizeCF }         from "./cloudflare-tts.js";

function provider(): string {
  return (process.env.TTS_PROVIDER ?? "elevenlabs").trim().toLowerCase();
}

export async function synthesize(
  text: string,
  voiceId?: string,
  modelId?: string,
): Promise<{ url: string; durationMs: number }> {
  const p = provider();
  if (p === "cloudflare" || p === "cf") return synthesizeCF(text, voiceId);
  return synthesizeElevenLabs(text, voiceId, modelId);
}
