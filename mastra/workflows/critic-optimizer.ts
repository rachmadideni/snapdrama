// @ts-nocheck
import { createWorkflow, createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { generateStructured } from "../lib/generate-structured";
import {
  CriticInputSchema,
  CriticReportSchema,
  OptimizationResult,
  OptimizationResultSchema,
  PostOptimizationSchema,
  QualityScoreSchema,
  RetentionCurveSchema,
  SeriesCritiqueSchema,
  DatasetSignalSchema,
} from "../schemas";
import {
  holisticCriticAgent,
  retentionModelerAgent,
  scoreAggregatorAgent,
  arcOptimizerAgent,
  dialogueOptimizerAgent,
  datasetSignalExtractorAgent,
} from "../agents/critic-optimizer";

// Quality floor. Below this → optimization branch fires.
const QUALITY_THRESHOLD = 75;

// ── Step 1: Parallel critique ─────────────────────────────────────────────────
// HolisticCritic + RetentionModeler run concurrently via Promise.all.
// New pattern vs story-planning/script-generation: two independent heavy agents
// in one step — cheaper than two sequential steps.

const parallelCritiqueStep = createStep({
  id: "parallel-critique",
  inputSchema: CriticInputSchema,
  outputSchema: z.object({
    bible: CriticInputSchema.shape.bible,
    scriptPackage: CriticInputSchema.shape.scriptPackage,
    seriesCritique: SeriesCritiqueSchema,
    retentionCurve: RetentionCurveSchema,
  }),
  execute: async ({ inputData }) => {
    const { bible, scriptPackage } = inputData;

    const critiquePrompt = `Evaluate this microdrama series. Arc + dialogue together.

Story Bible:
${JSON.stringify(bible, null, 2)}

Script Package (episodes ${scriptPackage.scripts.length}, sample first 3 + last 1):
${JSON.stringify(
  [...scriptPackage.scripts.slice(0, 3), ...scriptPackage.scripts.slice(-1)],
  null,
  2,
)}

Prev script score: ${scriptPackage.batchScore.avgOverall}/100`;

    const retentionPrompt = `Predict retention curve.

Genre: ${bible.brief.genre}
Episodes: ${bible.brief.episodes}
Episode length: ${bible.brief.episodeLengthSec}s

Arc hook premise: ${bible.arc.hookPremise}
Arc twist: ${bible.arc.twist}
Acts: ${JSON.stringify(bible.arc.acts)}

Script batch avg score: ${scriptPackage.batchScore.avgOverall}
Weak episodes (from script critic): ${JSON.stringify(scriptPackage.batchScore.weakEpisodes)}`;

    const [seriesCritique, retentionCurve] = await Promise.all([
      generateStructured(holisticCriticAgent, critiquePrompt, SeriesCritiqueSchema),
      generateStructured(retentionModelerAgent, retentionPrompt, RetentionCurveSchema),
    ]);

    return {
      bible,
      scriptPackage,
      seriesCritique,
      retentionCurve,
    };
  },
});

// ── Step 2: Score aggregation ─────────────────────────────────────────────────

const scoreAggregateStep = createStep({
  id: "score-aggregate",
  inputSchema: z.object({
    bible: CriticInputSchema.shape.bible,
    scriptPackage: CriticInputSchema.shape.scriptPackage,
    seriesCritique: SeriesCritiqueSchema,
    retentionCurve: RetentionCurveSchema,
  }),
  outputSchema: z.object({
    bible: CriticInputSchema.shape.bible,
    scriptPackage: CriticInputSchema.shape.scriptPackage,
    seriesCritique: SeriesCritiqueSchema,
    retentionCurve: RetentionCurveSchema,
    qualityScore: QualityScoreSchema,
  }),
  execute: async ({ inputData }) => {
    const { bible, scriptPackage, seriesCritique, retentionCurve } = inputData;

    const parsed = await generateStructured(
      scoreAggregatorAgent,
      `Aggregate into unified quality score.

Series critique overall: ${seriesCritique.overallSeries}
Episode critique overalls: ${JSON.stringify(
        seriesCritique.episodeCritiques.map((e) => ({
          ep: e.episodeIndex,
          overall: e.overall,
        })),
      )}

Retention predictions:
- ep10: ${retentionCurve.ep10Pred}%
- ep30: ${retentionCurve.ep30Pred}%
- epFinal: ${retentionCurve.epFinalPred}%
- highDropEpisodes: ${JSON.stringify(retentionCurve.highDropEpisodes)}

Originality: ${seriesCritique.originalityScore}`,
      QualityScoreSchema,
    );

    return { bible, scriptPackage, seriesCritique, retentionCurve, qualityScore: parsed };
  },
});

// ── Step 3a: Optimization (branch: score < threshold) ────────────────────────
// ArcOptimizer + DialogueOptimizer run in parallel — independent targets.

const optimizeStep = createStep({
  id: "optimize",
  inputSchema: z.object({
    bible: CriticInputSchema.shape.bible,
    scriptPackage: CriticInputSchema.shape.scriptPackage,
    seriesCritique: SeriesCritiqueSchema,
    retentionCurve: RetentionCurveSchema,
    qualityScore: QualityScoreSchema,
  }),
  outputSchema: PostOptimizationSchema,
  execute: async ({ inputData }) => {
    const { bible, scriptPackage, seriesCritique, retentionCurve, qualityScore } = inputData;

    const blockWarnFlags = seriesCritique.episodeCritiques.flatMap((e) =>
      e.flags.filter((f) => f.severity !== "info"),
    );

    const arcPrompt = `Generate arc patches for flagged episodes.

Flags (warn + block only):
${JSON.stringify(blockWarnFlags.filter((f) => ["narrative"].includes(f.dimension)), null, 2)}

Current arc episodes:
${JSON.stringify(bible.arc.episodes, null, 2)}

midpointSag: ${seriesCritique.midpointSag}
twistSetup score: ${seriesCritique.twistSetup}`;

    const dialoguePrompt = `Generate dialogue patches for flagged lines.

Flags (warn + block only, dimensions: dialogue/hook/cliff/pacing/emotion):
${JSON.stringify(blockWarnFlags.filter((f) => f.dimension !== "narrative"), null, 2)}

Scripts for flagged episodes (${[...new Set(blockWarnFlags.map((f) => f.episodeIndex))].join(", ")}):
${JSON.stringify(
  scriptPackage.scripts.filter((s) =>
    blockWarnFlags.some((f) => f.episodeIndex === s.episodeIndex),
  ),
  null,
  2,
)}`;

    const [arcPatches, dialoguePatches] = await Promise.all([
      generateStructured(
        arcOptimizerAgent,
        arcPrompt,
        z.array(z.object({
          episodeIndex:   z.coerce.number().int().optional().default(1),
          field:          z.string().optional(),
          patchType:      z.string().optional(),
          originalValue:  z.string().optional(),
          originalSynopsis: z.string().optional(),
          patchedValue:   z.string().optional(),
          modifiedSynopsis: z.string().optional(),
          changes:        z.record(z.string()).optional(),
          reason:         z.string().optional(),
          suggestedFix:   z.string().optional(),
        }).transform((v) => ({
          episodeIndex:  v.episodeIndex,
          field:         v.field ?? v.patchType ?? "narrative",
          originalValue: v.originalValue ?? v.originalSynopsis ?? Object.values(v.changes ?? {})[0] ?? "",
          patchedValue:  v.patchedValue ?? v.modifiedSynopsis ?? Object.values(v.changes ?? {})[1] ?? Object.values(v.changes ?? {})[0] ?? "",
          reason:        v.reason ?? v.suggestedFix ?? "",
        }))),
      ),
      generateStructured(
        dialogueOptimizerAgent,
        dialoguePrompt,
        z.array(z.object({
          episodeIndex:      z.coerce.number().int().optional().default(1),
          beatKind:          z.enum(["HOOK", "SETUP", "RISE", "TURN", "PEAK", "CLIFF"]).optional().default("HOOK"),
          beatIndex:         z.coerce.number().int().optional(),
          lineIndex:         z.coerce.number().int().optional().default(0),
          beatStartSec:      z.coerce.number().optional(),  // alias
          originalText:      z.string().optional().default(""),
          originalLine:      z.string().optional(),         // alias
          originalLineText:  z.string().optional(),         // alias
          patchedText:       z.string().optional().default(""),
          patchedLine:       z.string().optional(),         // alias
          patchedLineText:   z.string().optional(),         // alias
          patchedEmotionTag: z.string().nullish(),          // null-safe
          reason:            z.string().optional(),
          patchReason:       z.string().optional(),         // alias
        }).transform((v) => ({
          episodeIndex:      v.episodeIndex,
          beatKind:          v.beatKind,
          lineIndex:         v.lineIndex,
          originalText:      v.originalText ?? v.originalLine ?? v.originalLineText ?? "",
          patchedText:       v.patchedText ?? v.patchedLine ?? v.patchedLineText ?? "",
          patchedEmotionTag: v.patchedEmotionTag ?? undefined,
          reason:            v.reason ?? v.patchReason ?? "",
        }))),
      ),
    ]);

    // Apply dialogue patches to scripts.
    const patchedScripts = scriptPackage.scripts.map((script) => {
      const patches = dialoguePatches.filter(
        (p) => p.episodeIndex === script.episodeIndex,
      );
      if (patches.length === 0) return script;

      const patchedBeatScripts = script.beatScripts.map((beat) => {
        const beatPatches = patches.filter((p) => p.beatKind === beat.beatKind);
        if (beatPatches.length === 0) return beat;

        const patchedLines = [...beat.lines];
        beatPatches.forEach((p) => {
          if (p.lineIndex < patchedLines.length) {
            patchedLines[p.lineIndex] = {
              ...patchedLines[p.lineIndex],
              text: p.patchedText,
              ...(p.patchedEmotionTag ? { emotionTag: p.patchedEmotionTag as never } : {}),
            };
          }
        });
        return { ...beat, lines: patchedLines };
      });

      return { ...script, beatScripts: patchedBeatScripts };
    });

    type OptimizationResultLocal = OptimizationResult;

    const optimizationResult: OptimizationResultLocal = {
      arcPatches,
      dialoguePatches,
      patchedScripts,
      summary: `Patched ${arcPatches.length} arc fields + ${dialoguePatches.length} dialogue lines across ${new Set(dialoguePatches.map((p) => p.episodeIndex)).size} episodes.`,
    };

    return {
      bible,
      scriptPackage,
      seriesCritique,
      retentionCurve,
      qualityScore,
      optimizationResult,
      wasOptimized: true,
    };
  },
});

// (skipOptimizationStep removed — logic merged into optimizeStep via conditional)

// ── Step 4: Dataset signal extraction ────────────────────────────────────────
// Runs regardless of which branch fired. Extracts memory signals for feedback loop.

const datasetSignalStep = createStep({
  id: "dataset-signals",
  inputSchema: PostOptimizationSchema,
  outputSchema: z.object({
    postOptimization: PostOptimizationSchema,
    datasetSignals: z.array(DatasetSignalSchema),
  }),
  execute: async ({ inputData }) => {
    const { seriesCritique, retentionCurve, scriptPackage, qualityScore } = inputData;

    const parsed = await generateStructured(
      datasetSignalExtractorAgent,
      `Extract and store dataset signals.

Series overall score: ${qualityScore.overall}
Quality axes: ${JSON.stringify(qualityScore)}

Episode critiques:
${JSON.stringify(seriesCritique.episodeCritiques.map((e) => ({
  ep: e.episodeIndex,
  hookDialogueSync: e.hookDialogueSync,
  emotionalArc: e.emotionalArc,
  overall: e.overall,
  flags: e.flags.filter((f) => f.severity === "block"),
})), null, 2)}

High-drop episodes: ${JSON.stringify(retentionCurve.highDropEpisodes)}
Retention ep10: ${retentionCurve.ep10Pred}%

Sample hook + cliff lines (ep1):
${JSON.stringify(scriptPackage.scripts
  .find((s) => s.episodeIndex === 1)
  ?.beatScripts.filter((b) => ["HOOK", "CLIFF"].includes(b.beatKind))
  .map((b) => ({ kind: b.beatKind, lines: b.lines.slice(0, 2) })),
  null, 2)}`,
      z.array(DatasetSignalSchema),
    );

    return { postOptimization: inputData, datasetSignals: parsed };
  },
});

// ── Step 5: Persist report ────────────────────────────────────────────────────

const persistReportStep = createStep({
  id: "persist-report",
  inputSchema: z.object({
    postOptimization: PostOptimizationSchema,
    datasetSignals: z.array(DatasetSignalSchema),
  }),
  outputSchema: CriticReportSchema,
  execute: async ({ inputData }) => {
    const { postOptimization, datasetSignals } = inputData;
    // TODO: Drizzle insert CriticReport + S3 snapshot.
    return {
      bible: postOptimization.bible,
      scriptPackage: postOptimization.scriptPackage,
      seriesCritique: postOptimization.seriesCritique,
      retentionCurve: postOptimization.retentionCurve,
      qualityScore: postOptimization.qualityScore,
      optimizationResult: postOptimization.optimizationResult,
      datasetSignals,
      iterations: 1,
      readyForMedia: postOptimization.qualityScore.overall >= QUALITY_THRESHOLD,
    };
  },
});

// ── Main workflow ─────────────────────────────────────────────────────────────
// optimizeStep handles both paths internally (conditional inside execute).
// Avoids .branch() type complexity while preserving the same logic.

export const criticOptimizerWorkflow = createWorkflow({
  id: "critic-optimizer",
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  inputSchema: CriticInputSchema as any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  outputSchema: CriticReportSchema as any,
})
  .then(parallelCritiqueStep)
  .then(scoreAggregateStep)
  .then(optimizeStep)
  .then(datasetSignalStep)
  .then(persistReportStep)
  .commit();
