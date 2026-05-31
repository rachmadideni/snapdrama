// @ts-nocheck
import { createWorkflow, createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { generateStructured } from "../lib/generate-structured";
import {
  BibleSchema,
  CharVoiceProfileSchema,
  DialogueMemoryHitSchema,
  EpisodeScriptSchema,
  ScriptBatchScoreSchema,
  ScriptPackageSchema,
  VoiceConsistencyReportSchema,
} from "../schemas";
import {
  voiceProfilerAgent,
  dialogueWriterAgent,
  voiceConsistencyAgent,
  scriptCriticAgent,
  dialoguePatcherAgent,
} from "../agents/script-generation";

const TARGET_OVERALL = 80;
const MAX_ITER = 3;

// ── Step 1: Pull dialogue memory ──────────────────────────────────────────────

const dialogueMemoryStep = createStep({
  id: "dialogue-memory-lookup",
  inputSchema: BibleSchema,
  outputSchema: z.object({
    bible: BibleSchema,
    hits: z.array(DialogueMemoryHitSchema),
  }),
  execute: async ({ inputData }) => {
    // TODO: real pgvector query — inline stub
    const hits = [
      { kind: "winning_hook_line" as const, snippet: '"Wait… this is your ring." (pause) "…when did we get married?"', score: 0.94 },
      { kind: "winning_cliff_line" as const, snippet: '"Don\'t answer that." (phone keeps ringing)', score: 0.89 },
    ];
    return { bible: inputData, hits };
  },
});

// ── Step 2: Build char voice profiles (once, not in loop) ────────────────────

const buildVoiceProfilesStep = createStep({
  id: "build-voice-profiles",
  inputSchema: z.object({
    bible: BibleSchema,
    hits: z.array(DialogueMemoryHitSchema),
  }),
  outputSchema: z.object({
    bible: BibleSchema,
    hits: z.array(DialogueMemoryHitSchema),
    charVoiceProfiles: z.array(CharVoiceProfileSchema),
  }),
  execute: async ({ inputData }) => {
    const { bible, hits } = inputData;
    const parsed = await generateStructured(
      voiceProfilerAgent,
      `Build voice profiles for all characters in this story bible.

Characters:
${JSON.stringify(bible.arc.characters, null, 2)}

Series tone: ${bible.brief.tone}
Genre: ${bible.brief.genre}
Theme: ${bible.arc.theme}`,
      z.array(CharVoiceProfileSchema),
      { maxTokens: 2048 },
    );
    return { bible, hits, charVoiceProfiles: parsed };
  },
});

// ── Step 3: Write dialogue for all episodes (parallel) ───────────────────────

const dialogueWriteParallelStep = createStep({
  id: "dialogue-write-parallel",
  inputSchema: z.object({
    bible: BibleSchema,
    hits: z.array(DialogueMemoryHitSchema).optional().default([]),
    charVoiceProfiles: z.array(CharVoiceProfileSchema),
    previousScripts: z.array(EpisodeScriptSchema).optional(),
    previousBatchScore: ScriptBatchScoreSchema.optional(),
  }),
  outputSchema: z.object({
    bible: BibleSchema,
    charVoiceProfiles: z.array(CharVoiceProfileSchema),
    scripts: z.array(EpisodeScriptSchema),
  }),
  execute: async ({ inputData }) => {
    const { bible, hits, charVoiceProfiles, previousScripts, previousBatchScore } = inputData;

    const memoryBlock = hits
      .map((h) => `- [${h.kind} ${h.score.toFixed(2)}] ${h.snippet}`)
      .join("\n");

    const voiceBlock = charVoiceProfiles
      .map((p) => `${p.character.name}: ${p.voiceNotes}`)
      .join("\n");

    // On patch iterations, only rewrite weak episodes (score < TARGET_OVERALL).
    const weakIndexes = previousBatchScore
      ? new Set(previousBatchScore.weakEpisodes)
      : null;

    const scripts = await Promise.all(
      bible.beatSheets.map(async (beatSheet) => {
        // Skip strong episodes on re-runs — keep existing script.
        if (weakIndexes && !weakIndexes.has(beatSheet.episodeIndex)) {
          const existing = previousScripts?.find(
            (s) => s.episodeIndex === beatSheet.episodeIndex,
          );
          if (existing) return existing;
        }

        const episodeStub = bible.arc.episodes.find(
          (e) => e.index === beatSheet.episodeIndex,
        );

        const flags =
          previousBatchScore?.scores
            .find((s) => s.episodeIndex === beatSheet.episodeIndex)
            ?.flags.filter((f) => f.severity !== "info") ?? [];

        const prompt =
          flags.length > 0
            ? `Patch weak dialogue for episode ${beatSheet.episodeIndex}.

Critic flags to fix:
${JSON.stringify(flags, null, 2)}

Character voices:
${voiceBlock}

Beat sheet:
${JSON.stringify(beatSheet, null, 2)}

Previous script (patch only flagged beats):
${JSON.stringify(
  previousScripts?.find((s) => s.episodeIndex === beatSheet.episodeIndex),
  null,
  2,
)}`
            : `Write dialogue for episode ${beatSheet.episodeIndex} — "${episodeStub?.title ?? ""}".

Series: ${bible.arc.title} | Theme: ${bible.arc.theme}
Target length: ${bible.brief.episodeLengthSec}s

Character voices:
${voiceBlock}

Beat sheet:
${JSON.stringify(beatSheet, null, 2)}

Dialogue memory (reuse patterns for HOOK + CLIFF):
${memoryBlock}`;

        const agent = flags.length > 0 ? dialoguePatcherAgent : dialogueWriterAgent;
        return await generateStructured(agent, prompt, EpisodeScriptSchema, { maxTokens: 8192 });
      }),
    );

    return { bible, charVoiceProfiles, scripts };
  },
});

// ── Step 4: Voice consistency audit ──────────────────────────────────────────

const voiceConsistencyStep = createStep({
  id: "voice-consistency",
  inputSchema: z.object({
    bible: BibleSchema,
    charVoiceProfiles: z.array(CharVoiceProfileSchema),
    scripts: z.array(EpisodeScriptSchema),
  }),
  outputSchema: z.object({
    bible: BibleSchema,
    charVoiceProfiles: z.array(CharVoiceProfileSchema),
    scripts: z.array(EpisodeScriptSchema),
    voiceConsistency: VoiceConsistencyReportSchema,
  }),
  execute: async ({ inputData }) => {
    const { bible, charVoiceProfiles, scripts } = inputData;

    const parsed = await generateStructured(
      voiceConsistencyAgent,
      `Audit character voice consistency across all episodes.

Voice profiles:
${JSON.stringify(charVoiceProfiles, null, 2)}

Scripts (first 5 + last 2 for brevity, total ${scripts.length}):
${JSON.stringify([...scripts.slice(0, 5), ...scripts.slice(-2)], null, 2)}`,
      VoiceConsistencyReportSchema,
      { maxTokens: 2048 },
    );

    return { bible, charVoiceProfiles, scripts, voiceConsistency: parsed };
  },
});

// ── Step 5: Script critic ─────────────────────────────────────────────────────

const scriptCriticStep = createStep({
  id: "script-critic",
  inputSchema: z.object({
    bible: BibleSchema,
    charVoiceProfiles: z.array(CharVoiceProfileSchema),
    scripts: z.array(EpisodeScriptSchema),
    voiceConsistency: VoiceConsistencyReportSchema,
  }),
  outputSchema: z.object({
    bible: BibleSchema,
    charVoiceProfiles: z.array(CharVoiceProfileSchema),
    scripts: z.array(EpisodeScriptSchema),
    batchScore: ScriptBatchScoreSchema,
    iterationCount: z.number().int(),
  }),
  execute: async ({ inputData }) => {
    const { bible, charVoiceProfiles, scripts, voiceConsistency } = inputData;

    const parsed = await generateStructured(
      scriptCriticAgent,
      `Score all episode scripts.

Voice consistency issues to factor:
${JSON.stringify(voiceConsistency.issues, null, 2)}

Target episode length: ${bible.brief.episodeLengthSec}s
Score threshold: ${TARGET_OVERALL}

Scripts:
${JSON.stringify(scripts, null, 2)}`,
      ScriptBatchScoreSchema,
      { maxTokens: 4096 },
    );

    return {
      bible,
      charVoiceProfiles,
      scripts,
      batchScore: parsed,
      iterationCount: 1,
    };
  },
});

// ── Step 6: Persist scripts ───────────────────────────────────────────────────

const persistScriptsStep = createStep({
  id: "persist-scripts",
  inputSchema: z.object({
    bible: BibleSchema,
    charVoiceProfiles: z.array(CharVoiceProfileSchema),
    scripts: z.array(EpisodeScriptSchema),
    batchScore: ScriptBatchScoreSchema,
    iterationCount: z.number().int(),
  }),
  outputSchema: ScriptPackageSchema,
  execute: async ({ inputData }) => {
    // TODO: Drizzle insert ScriptPackage + S3 snapshot.
    return {
      bible: inputData.bible,
      charVoiceProfiles: inputData.charVoiceProfiles,
      scripts: inputData.scripts,
      batchScore: inputData.batchScore,
      iterations: inputData.iterationCount,
    };
  },
});

// ── Inner loop body ───────────────────────────────────────────────────────────
// Runs: write → voice-check → critic.
// On subsequent iters, dialogueWriteParallelStep patches only weak episodes.

const scriptLoopBody = createWorkflow({
  id: "script-loop-body",
  inputSchema: z.object({
    bible: BibleSchema,
    hits: z.array(DialogueMemoryHitSchema).optional().default([]),
    charVoiceProfiles: z.array(CharVoiceProfileSchema),
    previousScripts: z.array(EpisodeScriptSchema).optional(),
    previousBatchScore: ScriptBatchScoreSchema.optional(),
  }),
  outputSchema: z.object({
    bible: BibleSchema,
    hits: z.array(DialogueMemoryHitSchema).optional().default([]),
    charVoiceProfiles: z.array(CharVoiceProfileSchema),
    scripts: z.array(EpisodeScriptSchema),
    batchScore: ScriptBatchScoreSchema,
    iterationCount: z.number().int(),
  }),
})
  .then(dialogueWriteParallelStep)
  .then(voiceConsistencyStep)
  .then(scriptCriticStep)
  .commit();

// ── Main workflow ─────────────────────────────────────────────────────────────
// Input: Bible (output of story-planning workflow)
// Output: ScriptPackage

export const scriptGenerationWorkflow = createWorkflow({
  id: "script-generation",
  inputSchema: BibleSchema,
  outputSchema: ScriptPackageSchema,
})
  .then(dialogueMemoryStep)
  .then(buildVoiceProfilesStep)
  .dountil(scriptLoopBody, async ({ inputData, iterationCount }) => {
    const avg = inputData?.batchScore?.avgOverall ?? 0;
    return avg >= TARGET_OVERALL || iterationCount >= MAX_ITER;
  })
  .then(persistScriptsStep)
  .commit();

// Skips voice profiling — used when voice profiles come from an external source (e.g. ChatGPT).
// Single pass: no dialogue loop.
const stubDialogueMemoryStep = createStep({
  id: "stub-dialogue-memory",
  inputSchema: z.object({
    bible: BibleSchema,
    charVoiceProfiles: z.array(CharVoiceProfileSchema),
  }),
  outputSchema: z.object({
    bible: BibleSchema,
    hits: z.array(DialogueMemoryHitSchema),
    charVoiceProfiles: z.array(CharVoiceProfileSchema),
  }),
  execute: async ({ inputData }) => {
    return {
      bible: inputData.bible,
      charVoiceProfiles: inputData.charVoiceProfiles,
      hits: [
        { kind: "winning_hook_line" as const, snippet: '"Wait… this is your ring." (pause) "…when did we get married?"', score: 0.94 },
        { kind: "winning_cliff_line" as const, snippet: '"Don\'t answer that." (phone keeps ringing)', score: 0.89 },
      ],
    };
  },
});

const persistScriptsFromVoicesStep = createStep({
  id: "persist-scripts-from-voices",
  inputSchema: z.object({
    bible: BibleSchema,
    charVoiceProfiles: z.array(CharVoiceProfileSchema),
    scripts: z.array(EpisodeScriptSchema),
    batchScore: ScriptBatchScoreSchema,
    iterationCount: z.number().int(),
  }),
  outputSchema: ScriptPackageSchema,
  execute: async ({ inputData }) => {
    return {
      bible: inputData.bible,
      charVoiceProfiles: inputData.charVoiceProfiles,
      scripts: inputData.scripts,
      batchScore: inputData.batchScore,
      iterations: inputData.iterationCount,
    };
  },
});

export const scriptGenerationFromVoicesWorkflow = createWorkflow({
  id: "script-generation-from-voices",
  inputSchema: z.object({
    bible: BibleSchema,
    charVoiceProfiles: z.array(CharVoiceProfileSchema),
  }),
  outputSchema: ScriptPackageSchema,
})
  .then(stubDialogueMemoryStep)
  .then(dialogueWriteParallelStep)
  .then(voiceConsistencyStep)
  .then(scriptCriticStep)
  .then(persistScriptsFromVoicesStep)
  .commit();
