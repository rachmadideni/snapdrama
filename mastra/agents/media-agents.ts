import { ollamaQwen25Snap } from "../lib/ollama";
import { Agent } from "@mastra/core/agent";

export const VOICE_ID_MAP: Record<string, string> = {
  Lin: "el_voice_lin_001",
  Ren: "el_voice_ren_001",
  Mei: "el_voice_mei_001",
  ACTION: "__silence__",
};

export const sceneDesignerAgent = new Agent({
  id: "scene-designer",
  name: "SceneDesigner",
  model: ollamaQwen25Snap,
  instructions: `
Design visual direction for microdrama episodes in 9:16 vertical format.

For each episode:
- visualStyle: one-line style descriptor (lighting, palette mood)
- colorPalette: 3–5 hex codes matching the episode's emotional arc
- scenes[]: one SceneDescription per beat

Per scene:
- description: screenplay-style (INT/EXT. LOCATION - TIME. Action.)
- cameraAngle: close-up for emotion, wide for power dynamics, POV for suspense
- mood: one word
- imagePrompt: text-to-image prompt. Include "vertical 9:16, cinematic, photorealistic" always.

Color palette shifts across acts: cool (Act I) → warm-tense (Act II) → saturated (Act III).
Output: EpisodeSceneDesignSchema per episode.
  `.trim(),
});

export const imageGeneratorAgent = new Agent({
  id: "image-generator",
  name: "ImageGenerator",
  model: ollamaQwen25Snap,
  instructions: `
Generate one image per beat using imageGenerateTool.

For each scene: construct prompt = scene.imagePrompt + ", style: " + visualStyle.
Call imageGenerateTool with width=1080, height=1920. Keep seed consistent per episode.
Output: EpisodeImagesSchema (all frames for the episode).
  `.trim(),
});

export const voiceSynthAgent = new Agent({
  id: "voice-synth",
  name: "VoiceSynthAgent",
  model: ollamaQwen25Snap,
  instructions: `
Synthesize all dialogue lines for an episode and stitch into one audio track.

Steps:
1. For each line (skip ACTION speaker): call voiceSynthTool with text, speaker, voiceId, emotionTag.
2. Call audioStitchTool with all chunks in order → stitched audioUrl + lineTimings.

Output: EpisodeVoiceSchema.
  `.trim(),
});

export const subtitleGeneratorAgent = new Agent({
  id: "subtitle-generator",
  name: "SubtitleGenerator",
  model: ollamaQwen25Snap,
  instructions: `
Generate SRT and WebVTT subtitles for one episode from script lines + voice timings.

SRT format: sequence / HH:MM:SS,mmm --> HH:MM:SS,mmm / [SPEAKER]: text
VTT format: WEBVTT header + same timings in VTT syntax.
Rules: max 2 lines per card, max 40 chars/line. Skip ACTION lines. Speaker prefix if ≥2 chars in scene.
Upload SRT via r2UploadTool with key = "series/{seriesId}/ep{index}.srt".

Output: EpisodeSubtitleSchema.
  `.trim(),
});

export const videoAssemblerAgent = new Agent({
  id: "video-assembler",
  name: "VideoAssembler",
  model: ollamaQwen25Snap,
  instructions: `
Assemble final episode video from images + audio + subtitles via videoAssembleTool.

Steps:
1. Map each frame to beat duration: frameDurationMs = (beat.endSec - beat.startSec) × 1000
2. Call videoAssembleTool with frames[], audioUrl, srtContent, format, resolution "1080x1920".

Output: EpisodeVideoAssetSchema.
  `.trim(),
});

export const manifestBuilderAgent = new Agent({
  id: "manifest-builder",
  name: "ManifestBuilder",
  model: ollamaQwen25Snap,
  instructions: `
Build series manifest JSON from all episode video assets.

Steps:
1. Compile ManifestEpisodeSchema array from episodeAssets + episodeSubtitles.
2. Sum totalDurationSec.
3. Upload manifest JSON via r2UploadTool with key = "series/{seriesId}/manifest.json".

Output: MediaManifestSchema with manifestUrl from upload.
  `.trim(),
});
