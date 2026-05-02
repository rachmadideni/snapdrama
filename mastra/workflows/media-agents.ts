// @ts-nocheck
import { createWorkflow, createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { generateStructured } from "../lib/generate-structured";
import {
  CriticReportSchema,
  EpisodeImagesSchema,
  EpisodeSceneDesignSchema,
  EpisodeSubtitleSchema,
  EpisodeVideoAssetSchema,
  EpisodeVoiceSchema,
  ImageGenOutputSchema,
  MediaManifestSchema,
  MediaPackageSchema,
  MediaSynthesisSchema,
  VoiceSynthOutputSchema,
} from "../schemas";
import {
  sceneDesignerAgent,
  imageGeneratorAgent,
  voiceSynthAgent,
  subtitleGeneratorAgent,
  videoAssemblerAgent,
  manifestBuilderAgent,
  VOICE_ID_MAP,
} from "../agents/media-agents";
import { r2UploadTool } from "../tools/media-agents";

// ── Step 0: Gate — only proceed if readyForMedia ──────────────────────────────

const readyCheckStep = createStep({
  id: "ready-check",
  inputSchema: CriticReportSchema,
  outputSchema: CriticReportSchema,
  execute: async ({ inputData }) => {
    if (!inputData.readyForMedia) {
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
  inputSchema: CriticReportSchema,
  outputSchema: z.object({
    criticReport: CriticReportSchema,
    sceneDesigns: z.array(EpisodeSceneDesignSchema),
  }),
  execute: async ({ inputData }) => {
    const { bible, scriptPackage } = inputData;

    const sceneDesigns = await Promise.all(
      bible.arc.episodes.map(async (ep) => {
        const beatSheet = bible.beatSheets.find((b) => b.episodeIndex === ep.index);
        const script = scriptPackage.scripts.find((s) => s.episodeIndex === ep.index);

        return await generateStructured(
          sceneDesignerAgent,
          `Design visual direction for episode ${ep.index} — "${ep.title}".

Series: ${bible.arc.title}
Theme: ${bible.arc.theme}
Tone: ${bible.brief.tone}
Format: ${bible.brief.format}
Act: ${ep.act}

Characters: ${JSON.stringify(bible.arc.characters)}
Locations: ${bible.arc.locations.join(", ")}

Beat sheet:
${JSON.stringify(beatSheet?.beats ?? [], null, 2)}

Script lines (first 3 beats):
${JSON.stringify(script?.beatScripts.slice(0, 3) ?? [], null, 2)}`,
          EpisodeSceneDesignSchema,
        );
      }),
    );

    return { criticReport: inputData, sceneDesigns };
  },
});

// ── Step 2a: Image generation (all episodes, parallel beats per episode) ──────
// Feeds into .parallel() alongside voiceSynthAllStep.

const imageGenAllStep = createStep({
  id: "image-gen-all",
  inputSchema: z.object({
    criticReport: CriticReportSchema,
    sceneDesigns: z.array(EpisodeSceneDesignSchema),
  }),
  outputSchema: ImageGenOutputSchema,
  execute: async ({ inputData }) => {
    const { criticReport, sceneDesigns } = inputData;

    const episodeImages = await Promise.all(
      sceneDesigns.map(async (design) => {
        const beatSheet = criticReport.bible.beatSheets.find(
          (b) => b.episodeIndex === design.episodeIndex,
        );

        const parsed = await generateStructured(
          imageGeneratorAgent,
          `Generate frames for episode ${design.episodeIndex}.

Visual style: ${design.visualStyle}
Color palette: ${design.colorPalette.join(", ")}

Scenes to generate (one frame per beat):
${JSON.stringify(
  design.scenes.map((s, i) => ({
    index: i,
    beatKind: s.beatKind,
    imagePrompt: s.imagePrompt,
    cameraAngle: s.cameraAngle,
  })),
  null,
  2,
)}

Episode length: ${beatSheet?.beats.length ?? 6} beats`,
          EpisodeImagesSchema,
        );

        return { ...parsed, episodeIndex: design.episodeIndex };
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
  }),
  outputSchema: VoiceSynthOutputSchema,
  execute: async ({ inputData }) => {
    const { criticReport, sceneDesigns } = inputData;
    const { scriptPackage } = criticReport;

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

        return await generateStructured(
          subtitleGeneratorAgent,
          `Generate subtitles for episode ${script.episodeIndex} — "${script.episodeTitle}".

Series ID: ${seriesId}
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
)}`,
          EpisodeSubtitleSchema,
        );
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

        const parsed = await generateStructured(
          videoAssemblerAgent,
          `Assemble video for episode ${ep.index} — "${ep.title}".

Format: ${criticReport.bible.brief.format}
Resolution: 1080x1920

Frames (${frames.length}):
${JSON.stringify(frames, null, 2)}

Audio URL: ${voice?.audioUrl ?? ""}
Audio duration: ${voice ? voice.durationMs / 1000 : 0}s
SRT subtitle content:
${subtitles?.srtContent ?? ""}`,
          EpisodeVideoAssetSchema,
        );

        return { ...parsed, episodeIndex: ep.index, episodeTitle: ep.title };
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

    const parsed = await generateStructured(
      manifestBuilderAgent,
      `Build series manifest.

Series ID: ${seriesId}
Series title: ${criticReport.bible.arc.title}
Language: ${criticReport.bible.brief.language}
Format: ${criticReport.bible.brief.format}

Episode assets:
${JSON.stringify(
  episodeAssets.map((a) => ({
    index: a.episodeIndex,
    title: a.episodeTitle,
    videoUrl: a.videoUrl,
    thumbnailUrl: a.thumbnailUrl,
    durationSec: a.durationSec,
    format: a.format,
    resolution: a.resolution,
  })),
  null,
  2,
)}

Subtitle URLs:
${JSON.stringify(
  episodeSubtitles.map((s) => ({ index: s.episodeIndex, subtitleUrl: s.subtitleUrl })),
  null,
  2,
)}`,
      MediaManifestSchema,
    );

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
  execute: async ({ inputData }) => {
    const { criticReport, episodeAssets, manifest } = inputData;
    // TODO: Drizzle insert MediaPackage record + link to Project in DB.
    return {
      criticReport,
      sceneDesigns: [],
      episodeAssets,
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
  inputSchema: CriticReportSchema as any,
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
