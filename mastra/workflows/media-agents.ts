// @ts-nocheck
import { createWorkflow, createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { createHash } from "node:crypto";
import { generateStructured } from "../lib/generate-structured";
import {
  CriticReportSchema,
  EpisodeImagesSchema,
  EpisodeSceneDesignSchema,
  EpisodeSubtitleSchema,
  EpisodeSubtitleOutputSchema,
  EpisodeVideoAssetSchema,
  EpisodeVoiceSchema,
  ImageGenOutputSchema,
  MediaManifestSchema,
  MediaPackageSchema,
  MediaSynthesisSchema,
  VoiceSynthOutputSchema,
  type SubtitleLine,
} from "../schemas";
import {
  sceneDesignerAgent,
  voiceSynthAgent,
  subtitleGeneratorAgent,
  videoAssemblerAgent,
  manifestBuilderAgent,
  VOICE_ID_MAP,
} from "../agents/media-agents";
import { uploadToR2, r2UploadTool } from "../tools/media-agents";
import { imageProviderRouter } from "../lib/providers/index.js";
import type { CharRefPackData } from "../index.js";

// Slug name → characterId for portrait lookup
function toCharId(name: string): string {
  return name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
}

function buildSrt(lines: SubtitleLine[]): string {
  return lines.map((l) => `${l.idx}\n${l.start} --> ${l.end}\n${l.text}`).join("\n\n");
}

function buildVtt(lines: SubtitleLine[]): string {
  const body = lines
    .map((l) => `${l.start.replace(",", ".")} --> ${l.end.replace(",", ".")}\n${l.text}`)
    .join("\n\n");
  return `WEBVTT\n\n${body}`;
}

// Beat kind → best reference frame for visual consistency
const BEAT_FRAME_MAP: Record<string, string> = {
  HOOK:  "front_upper",   // engaging medium shot
  SETUP: "front_full",    // establishing full body
  RISE:  "front_full",    // tension build, full body
  TURN:  "face_close",    // emotional pivot, close-up
  PEAK:  "face_close",    // highest emotion, close-up
  CLIFF: "front_upper",   // cliffhanger, medium
};

type CharRefEntry = {
  frames: Record<string, string>;  // angle → URL
  referenceGridUrl: string | null; // composite reference sheet (3 angles + expressions)
  portraitUrl: string | null;
  appearancePrompt: string;
};

function buildCharRefMap(charRefPacks: CharRefPackData[]): Map<string, CharRefEntry> {
  const map = new Map<string, CharRefEntry>();
  for (const pack of charRefPacks) {
    // referenceFrameUrls may arrive as JSON string (postgres JSONB) or already-parsed object
    const raw = pack.referenceFrameUrls;
    let frames: Record<string, string> = {};
    if (typeof raw === "string") {
      try { frames = JSON.parse(raw); } catch { frames = {}; }
    } else if (raw && typeof raw === "object") {
      frames = raw as Record<string, string>;
    }
    map.set(pack.characterId, {
      frames,
      referenceGridUrl: pack.referenceGridUrl ?? null,
      portraitUrl:      pack.portraitUrl ?? null,
      appearancePrompt: pack.appearancePrompt,
    });
  }
  return map;
}

function pickRefFrames(entry: CharRefEntry, beatKind: string): string[] {
  const preferred = BEAT_FRAME_MAP[beatKind.toUpperCase()] ?? "front_upper";
  const primary = entry.frames[preferred] ?? entry.frames["front_upper"] ?? entry.portraitUrl;
  const secondary = preferred !== "front_full"
    ? (entry.frames["front_full"] ?? null)
    : (entry.frames["front_upper"] ?? null);
  return [primary, secondary].filter((u): u is string => Boolean(u));
}

// Extra context fields injected by worker — must pass through all steps unchanged
const MediaContextExtSchema = z.object({
  _projectId:     z.string().optional().default(""),
  _charRefPacks:  z.array(z.any()).optional().default([]),
  _existingImages: z.record(z.string()).optional().default({}),
});

// Workflow input: CriticReport + context extras
const MediaWorkflowInputSchema = CriticReportSchema.merge(MediaContextExtSchema);
type MediaWorkflowInput = z.infer<typeof MediaWorkflowInputSchema>;

// ── Step 0: Gate — only proceed if readyForMedia ──────────────────────────────

const readyCheckStep = createStep({
  id: "ready-check",
  inputSchema: MediaWorkflowInputSchema,
  outputSchema: MediaWorkflowInputSchema,
  execute: async ({ inputData }) => {
    const threshold = parseInt(process.env.MEDIA_QUALITY_THRESHOLD ?? "0");
    if (!inputData.readyForMedia && inputData.qualityScore.overall < threshold) {
      throw new Error(
        `Series not ready for media. Quality score ${inputData.qualityScore.overall}/100 below threshold. Run critic-optimizer first.`,
      );
    }
    return inputData;
  },
});

// ── Step 1: Scene design (all episodes) ──────────────────────────────────────
// SceneDesigner produces visual direction for every episode via Promise.all.

const sceneDesignStep = createStep({
  id: "scene-design",
  inputSchema: MediaWorkflowInputSchema,
  outputSchema: z.object({
    criticReport: CriticReportSchema,
    sceneDesigns: z.array(EpisodeSceneDesignSchema),
    _projectId:     z.string().optional().default(""),
    _charRefPacks:  z.array(z.any()).optional().default([]),
    _existingImages: z.record(z.string()).optional().default({}),
  }),
  execute: async ({ inputData }) => {
    const { bible, scriptPackage, _projectId, _charRefPacks, _existingImages } = inputData as MediaWorkflowInput;

    const sceneDesigns = await Promise.all(
      bible.arc.episodes.map(async (ep) => {
        const beatSheet = bible.beatSheets.find((b) => b.episodeIndex === ep.index);
        const script = scriptPackage.scripts.find((s) => s.episodeIndex === ep.index);

        // Build CHARACTER BIBLE from arc characters
        const characterBible = bible.arc.characters
          .map((c) => `- ${c.name} (${c.role}${c.age ? `, age ${c.age}` : ""}): ${c.traits?.join(", ") ?? ""}`)
          .join("\n");

        return await generateStructured(
          sceneDesignerAgent,
          `Design visual direction for episode ${ep.index} — "${ep.title}".

Series: ${bible.arc.title}
Theme: ${bible.arc.theme}
Tone: ${bible.brief.tone}
Format: ${bible.brief.format}
Act: ${ep.act}

[CHARACTER BIBLE]
${characterBible}

Locations: ${bible.arc.locations.join(", ")}

Camera vocabulary — use these specific movements in imagePrompt:
- Intimate emotion: slow push-in, extreme close-up
- Power dynamic: low-angle wide, dutch-angle
- Tension reveal: whip pan, over-shoulder medium
- Suspense: POV tracking, handheld
- Climax: rapid intercutting cues (describe action not motion)

Costume lock: Reference each character by appearance from CHARACTER BIBLE.
Always include character's signature outfit/style in imagePrompt.

Beat sheet:
${JSON.stringify(beatSheet?.beats ?? [], null, 2)}

Script lines (first 3 beats):
${JSON.stringify(script?.beatScripts.slice(0, 3) ?? [], null, 2)}`,
          EpisodeSceneDesignSchema,
        );
      }),
    );

    return {
      criticReport: inputData,
      sceneDesigns,
      _projectId,
      _charRefPacks,
      _existingImages,
    };
  },
});

// ── Step 2a: Image generation (all episodes, parallel beats per episode) ──────
// Feeds into .parallel() alongside voiceSynthAllStep.

const imageGenAllStep = createStep({
  id: "image-gen-all",
  inputSchema: z.object({
    criticReport: CriticReportSchema,
    sceneDesigns: z.array(EpisodeSceneDesignSchema),
    _projectId:      z.string().optional().default(""),
    _charRefPacks:   z.array(z.any()).optional().default([]),
    _existingImages: z.record(z.string()).optional().default({}),
  }),
  outputSchema: ImageGenOutputSchema,
  execute: async ({ inputData }) => {
    const { criticReport, sceneDesigns } = inputData;
    const charRefPacks: CharRefPackData[] = (inputData as any)._charRefPacks ?? [];
    const existingImages: Record<string, string> = (inputData as any)._existingImages ?? {};
    const charRefMap = buildCharRefMap(charRefPacks);

    const episodeImages = await Promise.all(
      sceneDesigns.map(async (design) => {
        const beatSheet = criticReport.bible.beatSheets.find(
          (b) => b.episodeIndex === design.episodeIndex,
        );

        const frames = await Promise.all(
          design.scenes.map(async (scene, sceneIdx) => {
            const existingKey = `ep${design.episodeIndex}_${sceneIdx}`;
            if (existingImages[existingKey]) {
              console.log(`[image-gen] skip ep=${design.episodeIndex} scene=${sceneIdx} — already exists`);
              return {
                beatKind: scene.beatKind,
                imageUrl: existingImages[existingKey],
                scenePrompt: null,
                seed: 0,
                model: "cached",
                widthPx: 1080,
                heightPx: 1920,
              };
            }

            const beat = beatSheet?.beats[sceneIdx];
            const seed = Math.floor(Math.random() * 999999);

            // All characters in this beat → collect refs
            const beatChars = (beat?.characters ?? []).slice(0, 2); // max 2
            const charRefs  = beatChars
              .map((name) => ({ name, ref: charRefMap.get(toCharId(name)) }))
              .filter((c) => c.ref);

            // For I2I scene gen: use portrait only (single clear face = best consistency)
            // Composite sheet confuses I2I model — use only as text prompt reference
            const referenceImageUrls: string[] = [];
            for (const { ref } of charRefs) {
              if (!ref) continue;
              // Portrait: single front-facing image, most reliable for I2I consistency
              if (ref.portraitUrl) referenceImageUrls.push(ref.portraitUrl);
            }

            // Build appearance description for each character
            const charAppearanceParts = charRefs.map(({ name, ref }) =>
              ref?.appearancePrompt
                ? `${name}: ${ref.appearancePrompt.split(",").slice(0, 8).join(",").trim()}`
                : name
            );
            const appearanceClause = charAppearanceParts.length > 0
              ? charAppearanceParts.join(". ")
              : (beatChars[0] ?? "the character");

            console.log(`[image-gen] ep=${design.episodeIndex} beat=${scene.beatKind} chars=${beatChars.join("+")} refUrls=${referenceImageUrls.length}`);

            const hasRef = referenceImageUrls.length > 0;
            const prompt = hasRef
              ? `Reference images show the characters: ${appearanceClause}. Scene: ${scene.imagePrompt}. Maintain each character's exact appearance — face, hair, skin tone, outfit. Style: ${design.visualStyle}, ${design.colorPalette[0] ?? "cinematic"}.`
              : `${scene.imagePrompt}. Characters and their appearance: ${appearanceClause}. Style: ${design.visualStyle}, ${design.colorPalette[0] ?? "cinematic"}`;

            let tempUrl: string;
            let usedModel: string;

            try {
              if (referenceImageUrls.length > 0) {
                const result = await imageProviderRouter.generateImage({
                  model: "seedream-4-5",
                  prompt,
                  referenceImageUrls,
                  size: "2K",
                });
                tempUrl = result.url;
                usedModel = "seedream-4-5-i2i";
              } else {
                const result = await imageProviderRouter.generateImage({
                  model: "seedream-4-5",
                  prompt,
                  size: "2K",
                });
                tempUrl = result.url;
                usedModel = "seedream-4-5";
              }
            } catch (err) {
              const msg = err instanceof Error ? err.message : String(err);
              const isRefError = referenceImageUrls.length > 0 && (
                msg.includes("404") || msg.includes("NotFound") ||
                msg.includes("does not exist") || msg.includes("Timeout") ||
                msg.includes("timeout") || msg.includes("400")
              );
              const isSensitive = msg.includes("SensitiveContent") || msg.includes("sensitive");

              if (isSensitive) {
                // Retry with safety prefix stripping bathroom/body context
                console.warn(`[image-gen] sensitive content detected, retry with safe prompt: ep=${design.episodeIndex} scene=${sceneIdx}`);
                const safePrompt = `${prompt} Fully clothed professional setting. No nudity. Family-friendly. Cinematic drama.`;
                try {
                  const result = await imageProviderRouter.generateImage({
                    model: "seedream-4-5",
                    prompt: safePrompt,
                    size: "2K",
                  });
                  tempUrl = result.url;
                  usedModel = "seedream-4-5-safe";
                } catch {
                  // Last resort: generic placeholder prompt
                  const genericPrompt = `${charAppearanceParts[0] ?? "A person"} standing in an interior space, dramatic cinematic lighting, vertical 9:16, photorealistic.`;
                  const result = await imageProviderRouter.generateImage({
                    model: "seedream-4-5",
                    prompt: genericPrompt,
                    size: "2K",
                  });
                  tempUrl = result.url;
                  usedModel = "seedream-4-5-generic";
                }
              } else if (isRefError) {
                console.warn(`[image-gen] i2i ref unavailable (${msg.slice(0, 80)}), fallback t2i: ep=${design.episodeIndex} scene=${sceneIdx}`);
                const result = await imageProviderRouter.generateImage({
                  model: "seedream-4-5",
                  prompt,
                  size: "2K",
                });
                tempUrl = result.url;
                usedModel = "seedream-4-5-fallback";
              } else {
                throw err;
              }
            }

            // Download + upload to R2
            const fetchRes = await fetch(tempUrl);
            if (!fetchRes.ok) throw new Error(`Frame fetch failed ${fetchRes.status}`);
            const buffer = Buffer.from(await fetchRes.arrayBuffer());
            const hash = createHash("sha256").update(buffer).digest("hex").slice(0, 8);
            const key = `frames/ep${design.episodeIndex}_beat${sceneIdx}_${hash}.jpg`;
            const imageUrl = await uploadToR2(key, buffer, "image/jpeg");

            console.log(`[image-gen] ep=${design.episodeIndex} beat=${scene.beatKind} model=${usedModel} chars=${beatChars.join("+") || "none"}`);

            return {
              beatKind: scene.beatKind,
              imageUrl,
              scenePrompt: prompt,
              seed,
              model: usedModel,
              widthPx: 1080,
              heightPx: 1920,
            };
          }),
        );

        return { episodeIndex: design.episodeIndex, frames };
      }),
    );

    return { criticReport, sceneDesigns, episodeImages };
  },
});

// ── Step 2b: Voice synthesis (all episodes, parallel) ────────────────────────
// Runs concurrently with imageGenAllStep via .parallel().

const voiceSynthAllStep = createStep({
  id: "voice-synth-all",
  inputSchema: z.object({
    criticReport: CriticReportSchema,
    sceneDesigns: z.array(EpisodeSceneDesignSchema),
    _projectId:      z.string().optional().default(""),
    _charRefPacks:   z.array(z.any()).optional().default([]),
    _existingImages: z.record(z.string()).optional().default({}),
  }),
  outputSchema: VoiceSynthOutputSchema,
  execute: async ({ inputData }) => {
    const { criticReport, sceneDesigns } = inputData;
    const { scriptPackage } = criticReport;

    if (process.env.AUDIO_ENABLED === "false") {
      console.log("[media] AUDIO_ENABLED=false — skipping voice synthesis");
      const stubVoices = scriptPackage.scripts.map((s) => ({
        episodeIndex: s.episodeIndex,
        audioUrl: "https://placeholder.r2.dev/audio-stub.mp3",
        durationMs: (criticReport.bible.brief.episodeLengthSec ?? 90) * 1000,
        lineTimings: [],
        voiceModel: "stub",
      }));
      return { criticReport, sceneDesigns, episodeVoices: stubVoices };
    }

    const episodeVoices = await Promise.all(
      scriptPackage.scripts.map(async (script) => {
        const allLines = script.beatScripts.flatMap((beat) =>
          beat.lines.map((line, idx) => ({
            lineIndex: idx,
            speaker: line.speaker,
            text: line.text,
            emotionTag: line.emotionTag,
            voiceId: VOICE_ID_MAP[line.speaker] ?? VOICE_ID_MAP["Lin"],
          })),
        );

        return await generateStructured(
          voiceSynthAgent,
          `Synthesize voice for episode ${script.episodeIndex} — "${script.episodeTitle}".

Lines to synthesize (${allLines.length} total):
${JSON.stringify(allLines, null, 2)}

Episode target duration: ${criticReport.bible.brief.episodeLengthSec}s`,
          EpisodeVoiceSchema,
        );
      }),
    );

    return { criticReport, sceneDesigns, episodeVoices };
  },
});

// ── Step 3: Merge parallel outputs ────────────────────────────────────────────
// After .parallel([imageGenAllStep, voiceSynthAllStep]) fires, both outputs
// arrive. This step merges them into a unified MediaSynthesis payload.

const mergeMediaStep = createStep({
  id: "merge-media",
  // .parallel() outputs keyed object: { [stepId]: stepOutput }
  inputSchema: z.object({
    "image-gen-all": ImageGenOutputSchema,
    "voice-synth-all": VoiceSynthOutputSchema,
  }),
  outputSchema: MediaSynthesisSchema,
  execute: async ({ inputData }) => {
    const imageOutput = inputData["image-gen-all"];
    const voiceOutput = inputData["voice-synth-all"];
    return {
      criticReport: imageOutput.criticReport,
      sceneDesigns: imageOutput.sceneDesigns,
      episodeImages: imageOutput.episodeImages,
      episodeVoices: voiceOutput.episodeVoices,
    };
  },
});

// ── Step 4: Subtitle generation (all episodes, parallel) ─────────────────────

const subtitleAllStep = createStep({
  id: "subtitle-all",
  inputSchema: MediaSynthesisSchema,
  outputSchema: z.object({
    mediaSynthesis: MediaSynthesisSchema,
    episodeSubtitles: z.array(EpisodeSubtitleSchema),
  }),
  execute: async ({ inputData }) => {
    const { criticReport, episodeVoices } = inputData;
    const seriesId = criticReport.bible.arc.title.replace(/\s+/g, "-").toLowerCase();

    const episodeSubtitles = await Promise.all(
      criticReport.scriptPackage.scripts.map(async (script) => {
        const voice = episodeVoices.find((v) => v.episodeIndex === script.episodeIndex);

        const output = await generateStructured(
          subtitleGeneratorAgent,
          `Generate subtitle timing data for episode ${script.episodeIndex} — "${script.episodeTitle}".

Language: ${criticReport.bible.brief.language}

Script lines with timings:
${JSON.stringify(
  script.beatScripts.flatMap((beat) =>
    beat.lines.map((line, idx) => ({
      lineIndex: idx,
      speaker: line.speaker,
      text: line.text,
      timing: voice?.lineTimings.find((t) => t.lineIndex === idx),
    })),
  ),
  null,
  2,
)}

Output a JSON object: { "episodeIndex": ${script.episodeIndex}, "lines": [ { "idx": 1, "start": "00:00:01,000", "end": "00:00:04,000", "text": "Speaker: line text" }, ... ] }`,
          EpisodeSubtitleOutputSchema,
        );

        const srtContent = buildSrt(output.lines);
        const vttContent = buildVtt(output.lines);

        // Upload SRT to R2
        let subtitleUrl = `https://placeholder.r2.dev/subtitle-stub.srt`;
        try {
          const srtKey = `series/${seriesId}/ep${script.episodeIndex}.srt`;
          subtitleUrl = await uploadToR2(srtKey, srtContent, "text/plain; charset=utf-8");
        } catch (e) {
          console.warn(`[subtitle] R2 upload failed ep ${script.episodeIndex}:`, e);
        }

        return EpisodeSubtitleSchema.parse({
          episodeIndex: output.episodeIndex,
          srtContent,
          vttContent,
          subtitleUrl,
        });
      }),
    );

    return { mediaSynthesis: inputData, episodeSubtitles };
  },
});

// ── Step 5: Video assembly (all episodes, parallel) ───────────────────────────

const videoAssemblyAllStep = createStep({
  id: "video-assembly-all",
  inputSchema: z.object({
    mediaSynthesis: MediaSynthesisSchema,
    episodeSubtitles: z.array(EpisodeSubtitleSchema),
  }),
  outputSchema: z.object({
    criticReport: CriticReportSchema,
    episodeAssets: z.array(EpisodeVideoAssetSchema),
    episodeSubtitles: z.array(EpisodeSubtitleSchema),
  }),
  execute: async ({ inputData }) => {
    const { mediaSynthesis, episodeSubtitles } = inputData;
    const { criticReport, episodeImages, episodeVoices, sceneDesigns } = mediaSynthesis;

    const episodeAssets = await Promise.all(
      criticReport.bible.arc.episodes.map(async (ep) => {
        const images = episodeImages.find((i) => i.episodeIndex === ep.index);
        const voice = episodeVoices.find((v) => v.episodeIndex === ep.index);
        const subtitles = episodeSubtitles.find((s) => s.episodeIndex === ep.index);
        const beatSheet = criticReport.bible.beatSheets.find(
          (b) => b.episodeIndex === ep.index,
        );

        const frames = (images?.frames ?? []).map((frame, idx) => ({
          imageUrl: frame.imageUrl,
          beatKind: frame.beatKind,
          durationMs: beatSheet?.beats[idx]
            ? (beatSheet.beats[idx].endSec - beatSheet.beats[idx].startSec) * 1000
            : 1500,
        }));

        // Video assembly is a stub — real video pipeline (FFmpeg/Remotion) runs outside Mastra.
        // Construct the asset record directly; no LLM call needed here.
        const durationSec = voice ? Math.round(voice.durationMs / 1000) : frames.length * 1.5;
        const parsed = {
          episodeIndex: ep.index,
          episodeTitle: ep.title,
          videoUrl:     `https://placeholder.r2.dev/videos/ep${ep.index}-stub.mp4`,
          thumbnailUrl: frames[0]?.imageUrl ?? `https://placeholder.r2.dev/thumb/ep${ep.index}.jpg`,
          durationSec,
          format:       criticReport.bible.brief.format ?? "vertical-9:16",
          resolution:   "1080x1920",
          sizeBytes:    0,
        };

        return parsed;
      }),
    );

    return {
      criticReport,
      episodeAssets,
      episodeSubtitles,
    };
  },
});

// ── Step 6: Manifest build ────────────────────────────────────────────────────

const manifestBuildStep = createStep({
  id: "manifest-build",
  inputSchema: z.object({
    criticReport: CriticReportSchema,
    episodeAssets: z.array(EpisodeVideoAssetSchema),
    episodeSubtitles: z.array(EpisodeSubtitleSchema),
  }),
  outputSchema: z.object({
    criticReport: CriticReportSchema,
    episodeAssets: z.array(EpisodeVideoAssetSchema),
    manifest: MediaManifestSchema,
  }),
  execute: async ({ inputData }) => {
    const { criticReport, episodeAssets, episodeSubtitles } = inputData;
    const seriesId = criticReport.bible.arc.title.replace(/\s+/g, "-").toLowerCase();

    // Manifest is pure aggregation — construct directly, no LLM needed.
    const episodes = episodeAssets.map((a) => {
      const sub = episodeSubtitles.find((s) => s.episodeIndex === a.episodeIndex);
      return {
        index:       a.episodeIndex,
        title:       a.episodeTitle,
        videoUrl:    a.videoUrl,
        thumbnailUrl: a.thumbnailUrl,
        subtitleUrl: sub?.subtitleUrl ?? "https://placeholder.r2.dev/subtitle-stub.srt",
        durationSec: a.durationSec,
        format:      a.format,
        resolution:  a.resolution,
      };
    });

    const manifestData = {
      seriesTitle:      criticReport.bible.arc.title,
      seriesId,
      totalEpisodes:    episodes.length,
      totalDurationSec: episodes.reduce((s, e) => s + e.durationSec, 0),
      format:           criticReport.bible.brief.format ?? "vertical-9:16",
      language:         criticReport.bible.brief.language ?? "id",
      episodes,
      manifestUrl:      `https://placeholder.r2.dev/series/${seriesId}/manifest.json`,
      createdAt:        new Date().toISOString(),
    };

    // Upload manifest JSON to R2
    try {
      const key = `series/${seriesId}/manifest.json`;
      const url = await uploadToR2(key, JSON.stringify(manifestData, null, 2), "application/json");
      manifestData.manifestUrl = url;
    } catch (e) {
      console.warn("[manifest] R2 upload failed:", e);
    }

    const parsed = MediaManifestSchema.parse(manifestData);
    return { criticReport, episodeAssets, manifest: parsed };
  },
});

// ── Step 7: Persist media package ─────────────────────────────────────────────

const persistMediaStep = createStep({
  id: "persist-media",
  inputSchema: z.object({
    criticReport: CriticReportSchema,
    episodeAssets: z.array(EpisodeVideoAssetSchema),
    manifest: MediaManifestSchema,
  }),
  outputSchema: MediaPackageSchema,
  execute: async ({ inputData, getStepResult }) => {
    const { criticReport, episodeAssets, manifest } = inputData;
    const mergeResult = getStepResult(mergeMediaStep);
    // TODO: Drizzle insert MediaPackage record + link to Project in DB.
    return {
      criticReport,
      sceneDesigns: [],
      episodeAssets,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      episodeImages: (mergeResult as any)?.episodeImages ?? [],
      manifest,
    };
  },
});

// ── Main workflow ─────────────────────────────────────────────────────────────
// Introduces .parallel() at workflow level — new pattern for this pipeline.
// Image gen + voice synth are fully independent → run concurrently.
// All other steps are sequential (dependencies on previous output).
//
// Pattern table across all pipelines:
//  story-planning   → .then() + .dountil()
//  script-generation → .then() + .dountil()
//  critic-optimizer → .then() + .branch()
//  media-agents     → .then() + .parallel()   ← NEW

export const mediaAgentsWorkflow = createWorkflow({
  id: "media-agents",
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  inputSchema: MediaWorkflowInputSchema as any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  outputSchema: MediaPackageSchema as any,
})
  .then(readyCheckStep)
  .then(sceneDesignStep)
  .parallel([imageGenAllStep, voiceSynthAllStep])   // image + voice concurrently
  .then(mergeMediaStep)
  .then(subtitleAllStep)
  .then(videoAssemblyAllStep)
  .then(manifestBuildStep)
  .then(persistMediaStep)
  .commit();
