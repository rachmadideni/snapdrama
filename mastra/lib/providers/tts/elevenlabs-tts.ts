// ElevenLabs TTS provider.
// TODO: replace stub with real ElevenLabs API call when ELEVENLABS_API_KEY is set.

export async function synthesizeElevenLabs(
  text: string,
  _voiceId?: string,
  _modelId?: string,
): Promise<{ url: string; durationMs: number }> {
  // TODO:
  //   const client = new ElevenLabsClient({ apiKey: process.env.ELEVENLABS_API_KEY });
  //   const audio = await client.generate({ voice: voiceId, text, model_id: modelId });
  //   const key = `audio/el-tts-${randomUUID()}.mp3`;
  //   await uploadToR2(key, Buffer.from(audio), "audio/mpeg");
  //   return { url: `${process.env.R2_PUBLIC_URL}/${key}`, durationMs: estimateDuration(text) };
  const durationMs = estimateDuration(text);
  return {
    url: `${process.env.R2_PUBLIC_URL ?? ""}/audio/el-stub_${Date.now()}.mp3`,
    durationMs,
  };
}

function estimateDuration(text: string): number {
  return Math.round((text.split(" ").length / 2.5) * 1000);
}
