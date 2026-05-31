// @ts-nocheck
import { createWorkflow, createStep } from "@mastra/core/workflows";
import { z } from "zod";
import { generateStructured } from "../lib/generate-structured";
import {
  ArcSchema,
  BeatSheetSchema,
  BibleSchema,
  BriefSchema,
  ContinuityReportSchema,
  MemoryHitSchema,
  ScoreSchema,
} from "../schemas";
import {
  arcGeneratorAgent,
  beatPlannerAgent,
  continuityCheckerAgent,
  criticPlannerAgent,
  arcPatcherAgent,
} from "../agents/story-planning";
import { buildArcPrompt } from "../lib/prompts/arc";

const TARGET_OVERALL = 75;
const MAX_ITER = Number(process.env.STORY_MAX_ITER ?? 1);

const memoryLookupStep = createStep({
  id: "memory-lookup",
  inputSchema: BriefSchema,
  outputSchema: z.object({
    brief: BriefSchema,
    hits: z.array(MemoryHitSchema),
  }),
  execute: async ({ inputData }) => {
    // TODO: real pgvector query — inline stub (tools called by agents, not steps directly)
    const hits = [
      { kind: "winning_hook" as const, snippet: "Wakes up married — ring on finger, no memory.", score: 0.92 },
      { kind: "trope_cliche" as const, snippet: "Long-lost heir reveal in episode 1.", score: 0.78 },
    ];
    return { brief: inputData, hits };
  },
});

const arcGenerateStep = createStep({
  id: "arc-generate",
  inputSchema: z.object({
    brief: BriefSchema,
    hits: z.array(MemoryHitSchema).optional().default([]),
    previousArc: ArcSchema.optional(),
    previousScore: ScoreSchema.optional(),
  }),
  outputSchema: z.object({
    brief: BriefSchema,
    arc: ArcSchema,
    iterationCount: z.number(),
  }),
  execute: async ({ inputData }) => {
    const { brief, hits = [], previousArc, previousScore } = inputData;
    const prompt = buildArcPrompt(brief, hits, previousArc, previousScore);
    const agent = previousArc ? arcPatcherAgent : arcGeneratorAgent;
    const parsed = await generateStructured(agent, prompt, ArcSchema, { maxTokens: 4096 });
    return {
      brief,
      arc: parsed,
      iterationCount: 0,
    };
  },
});

const beatPlanParallelStep = createStep({
  id: "beat-plan-parallel",
  inputSchema: z.object({
    brief: BriefSchema,
    arc: ArcSchema,
  }),
  outputSchema: z.object({
    brief: BriefSchema,
    arc: ArcSchema,
    beatSheets: z.array(BeatSheetSchema),
  }),
  execute: async ({ inputData }) => {
    const { brief, arc } = inputData;

    // Process one episode at a time — prevents job stall on slow local inference
    const sheets: z.infer<typeof BeatSheetSchema>[] = [];
    for (let i = 0; i < arc.episodes.length; i++) {
      const ep = arc.episodes[i];
      const totalSec = brief.episodeLengthSec;
      const char1 = arc.characters[0]?.name ?? "A";
      const char2 = arc.characters[1]?.name ?? "B";
      // Minimal prompt — small models struggle with long prompts
      const prompt = `Write a beat sheet JSON for episode ${ep.index}.
Ep title: "${ep.title}". Synopsis: ${ep.synopsis.slice(0, 80)}. Length: ${totalSec}s.
Characters: ${char1}, ${char2}.

Return ONLY this JSON (fill ... with real content, keep same structure):
{"episodeIndex":${ep.index},"episodeTitle":"${ep.title}","beats":[{"kind":"HOOK","startSec":0,"endSec":8,"description":"...","characters":["${char1}"],"location":"..."},{"kind":"SETUP","startSec":8,"endSec":25,"description":"...","characters":["${char1}","${char2}"],"location":"..."},{"kind":"RISE","startSec":25,"endSec":50,"description":"...","characters":["${char1}","${char2}"],"location":"..."},{"kind":"TURN","startSec":50,"endSec":70,"description":"...","characters":["${char1}","${char2}"],"location":"..."},{"kind":"PEAK","startSec":70,"endSec":82,"description":"...","characters":["${char1}"],"location":"..."},{"kind":"CLIFF","startSec":82,"endSec":${totalSec},"description":"...","characters":["${char1}"],"location":"..."}]}`;

      sheets.push(await generateStructured(beatPlannerAgent, prompt, BeatSheetSchema, { maxTokens: 2048 }));
    }

    return { brief, arc, beatSheets: sheets };
  },
});

const CONTINUITY_MIN_EPISODES = Number(process.env.CONTINUITY_MIN_EPISODES ?? 5);

const CONTINUITY_STUB = { consistent: true, issues: [] } as const;

const continuityStep = createStep({
  id: "continuity-check",
  inputSchema: z.object({
    brief: BriefSchema,
    arc: ArcSchema,
    beatSheets: z.array(BeatSheetSchema),
  }),
  outputSchema: z.object({
    brief: BriefSchema,
    arc: ArcSchema,
    beatSheets: z.array(BeatSheetSchema),
    continuity: ContinuityReportSchema,
  }),
  execute: async ({ inputData }) => {
    const { brief, arc, beatSheets } = inputData;

    if (arc.episodes.length < CONTINUITY_MIN_EPISODES) {
      console.log(`[story] skip continuity — ${arc.episodes.length} ep < threshold ${CONTINUITY_MIN_EPISODES}`);
      return { brief, arc, beatSheets, continuity: CONTINUITY_STUB };
    }

    const parsed = await generateStructured(
      continuityCheckerAgent,
      `Audit. Target length per ep: ${brief.episodeLengthSec}s.

Arc:
${JSON.stringify(arc, null, 2)}

Beat sheets:
${JSON.stringify(beatSheets, null, 2)}`,
      ContinuityReportSchema,
      { maxTokens: 2048 },
    );
    return { brief, arc, beatSheets, continuity: parsed };
  },
});

const criticStep = createStep({
  id: "critic-score",
  inputSchema: z.object({
    brief: BriefSchema,
    arc: ArcSchema,
    beatSheets: z.array(BeatSheetSchema),
    continuity: ContinuityReportSchema,
  }),
  outputSchema: z.object({
    brief: BriefSchema,
    arc: ArcSchema,
    beatSheets: z.array(BeatSheetSchema),
    score: ScoreSchema,
    iterationCount: z.number(),
  }),
  execute: async ({ inputData, getStepResult }) => {
    const { brief, arc, beatSheets, continuity } = inputData;
    const parsed = await generateStructured(
      criticPlannerAgent,
      `Score arc + beats. Continuity issues to factor:
${JSON.stringify(continuity, null, 2)}

Arc:
${JSON.stringify(arc, null, 2)}

Beat sheets (first 5 + last 2 shown for brevity, total ${beatSheets.length}):
${JSON.stringify([...beatSheets.slice(0, 5), ...beatSheets.slice(-2)], null, 2)}`,
      ScoreSchema,
      { maxTokens: 2048 },
    );

    const prev = getStepResult(arcGenerateStep);
    return {
      brief,
      arc,
      beatSheets,
      score: parsed,
      iterationCount: (prev?.iterationCount ?? 0) + 1,
    };
  },
});

const persistStep = createStep({
  id: "persist-bible",
  inputSchema: z.object({
    brief: BriefSchema,
    arc: ArcSchema,
    beatSheets: z.array(BeatSheetSchema),
    score: ScoreSchema,
    iterationCount: z.number(),
  }),
  outputSchema: BibleSchema,
  execute: async ({ inputData }) => {
    // TODO: write to Postgres + S3 snapshot.
    return {
      brief: inputData.brief,
      arc: inputData.arc,
      beatSheets: inputData.beatSheets,
      finalScore: inputData.score,
      iterations: inputData.iterationCount,
    };
  },
});

const planLoopBody = createWorkflow({
  id: "plan-loop-body",
  inputSchema: z.object({
    brief: BriefSchema,
    hits: z.array(MemoryHitSchema).optional().default([]),
    previousArc: ArcSchema.optional(),
    previousScore: ScoreSchema.optional(),
    // allow loop output fields to pass through on iteration 2+
    arc: ArcSchema.optional(),
    beatSheets: z.array(BeatSheetSchema).optional(),
    score: ScoreSchema.optional(),
    iterationCount: z.number().optional(),
  }),
  outputSchema: z.object({
    brief: BriefSchema,
    arc: ArcSchema,
    beatSheets: z.array(BeatSheetSchema),
    score: ScoreSchema,
    iterationCount: z.number(),
  }),
})
  .then(arcGenerateStep)
  .then(beatPlanParallelStep)
  .then(continuityStep)
  .then(criticStep)
  .commit();

export const storyPlanningWorkflow = createWorkflow({
  id: "story-planning",
  inputSchema: BriefSchema,
  outputSchema: BibleSchema,
})
  .then(memoryLookupStep)
  .dountil(planLoopBody, async ({ inputData, iterationCount }) => {
    const overall = inputData?.score?.overall ?? 0;
    return overall >= TARGET_OVERALL || iterationCount >= MAX_ITER;
  })
  .then(persistStep)
  .commit();

// Skips arc generation — used when arc comes from an external source (e.g. ChatGPT).
// Single pass: no critic loop.
const persistFromArcStep = createStep({
  id: "persist-bible-from-arc",
  inputSchema: z.object({
    brief: BriefSchema,
    arc: ArcSchema,
    beatSheets: z.array(BeatSheetSchema),
    score: ScoreSchema,
    iterationCount: z.number(),
  }),
  outputSchema: BibleSchema,
  execute: async ({ inputData }) => {
    return {
      brief: inputData.brief,
      arc: inputData.arc,
      beatSheets: inputData.beatSheets,
      finalScore: inputData.score,
      iterations: inputData.iterationCount,
    };
  },
});

export const storyPlanningFromArcWorkflow = createWorkflow({
  id: "story-planning-from-arc",
  inputSchema: z.object({ brief: BriefSchema, arc: ArcSchema }),
  outputSchema: BibleSchema,
})
  .then(beatPlanParallelStep)
  .then(continuityStep)
  .then(criticStep)
  .then(persistFromArcStep)
  .commit();
