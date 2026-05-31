import { Mastra } from "@mastra/core";
import type { Brief, Arc, BeatSheet, CharVoiceProfile, EpisodeScript, Bible, CriticInput, CriticReport, MediaPackage, ScriptPackage } from "./schemas";
export type { Brief, Arc, BeatSheet, CharVoiceProfile, EpisodeScript, Bible, CriticInput, CriticReport, MediaPackage, ScriptPackage };

// ── Agents ────────────────────────────────────────────────────────────────────
import {
  arcGeneratorAgent, beatPlannerAgent, continuityCheckerAgent,
  criticPlannerAgent, arcPatcherAgent,
} from "./agents/story-planning";
import {
  voiceProfilerAgent, dialogueWriterAgent, hookSpecialistAgent,
  scriptCriticAgent, dialoguePatcherAgent, voiceConsistencyAgent,
} from "./agents/script-generation";
import {
  holisticCriticAgent, retentionModelerAgent, scoreAggregatorAgent,
  arcOptimizerAgent, dialogueOptimizerAgent, datasetSignalExtractorAgent,
} from "./agents/critic-optimizer";
import {
  sceneDesignerAgent, imageGeneratorAgent, voiceSynthAgent,
  subtitleGeneratorAgent, videoAssemblerAgent, manifestBuilderAgent,
} from "./agents/media-agents";

// ── Workflows ─────────────────────────────────────────────────────────────────
import { storyPlanningWorkflow, storyPlanningFromArcWorkflow } from "./workflows/story-planning";
import { scriptGenerationWorkflow, scriptGenerationFromVoicesWorkflow } from "./workflows/script-generation";
import { criticOptimizerWorkflow } from "./workflows/critic-optimizer";
import { mediaAgentsWorkflow } from "./workflows/media-agents";

// ── Single Mastra instance ────────────────────────────────────────────────────

export const mastra = new Mastra({
  agents: {
    // Story / Planning
    arcGeneratorAgent, beatPlannerAgent, continuityCheckerAgent,
    criticPlannerAgent, arcPatcherAgent,
    // Script Generation
    voiceProfilerAgent, dialogueWriterAgent, hookSpecialistAgent,
    scriptCriticAgent, dialoguePatcherAgent, voiceConsistencyAgent,
    // Critic / Optimizer
    holisticCriticAgent, retentionModelerAgent, scoreAggregatorAgent,
    arcOptimizerAgent, dialogueOptimizerAgent, datasetSignalExtractorAgent,
    // Media Agents
    sceneDesignerAgent, imageGeneratorAgent, voiceSynthAgent,
    subtitleGeneratorAgent, videoAssemblerAgent, manifestBuilderAgent,
  },
  workflows: {
    storyPlanningWorkflow,
    storyPlanningFromArcWorkflow,
    scriptGenerationWorkflow,
    scriptGenerationFromVoicesWorkflow,
    criticOptimizerWorkflow,
    mediaAgentsWorkflow,
  },
});

// ── Pipeline helpers ──────────────────────────────────────────────────────────

export async function runStoryPlanning(brief: Brief): Promise<Bible> {
  const run = await mastra.getWorkflow("storyPlanningWorkflow").createRun();
  const result = await run.start({ inputData: brief });
  if (result.status !== "success") throw new Error(`Story planning failed: ${result.status}`);
  return result.result as Bible;
}

export async function runStoryPlanningFromArc(input: { brief: Brief; arc: Arc }): Promise<Bible> {
  const run = await mastra.getWorkflow("storyPlanningFromArcWorkflow").createRun();
  const result = await run.start({ inputData: input });
  if (result.status !== "success") throw new Error(`Story planning (from arc) failed: ${result.status}`);
  return result.result as Bible;
}

export async function runScriptGeneration(bible: Bible): Promise<ScriptPackage> {
  const run = await mastra.getWorkflow("scriptGenerationWorkflow").createRun();
  const result = await run.start({ inputData: bible });
  if (result.status !== "success") throw new Error(`Script generation failed: ${result.status}`);
  return result.result as ScriptPackage;
}

export async function runScriptGenerationFromVoices(input: { bible: Bible; charVoiceProfiles: CharVoiceProfile[] }): Promise<ScriptPackage> {
  const run = await mastra.getWorkflow("scriptGenerationFromVoicesWorkflow").createRun();
  const result = await run.start({ inputData: input });
  if (result.status !== "success") throw new Error(`Script generation (from voices) failed: ${result.status}`);
  return result.result as ScriptPackage;
}

function bypassCriticReport(input: CriticInput): CriticReport {
  return {
    bible: input.bible,
    scriptPackage: input.scriptPackage,
    seriesCritique: {
      episodeCritiques: [],
      seriesCoherence: 80,
      originalityScore: 80,
      midpointSag: false,
      twistSetup: 80,
      overallSeries: 80,
    },
    retentionCurve: {
      byEpisode: [],
      ep10Pred: 80,
      ep30Pred: 70,
      epFinalPred: 60,
      highDropEpisodes: [],
    },
    qualityScore: {
      narrative: 80,
      dialogue: 80,
      retention: 80,
      originality: 80,
      overall: 80,
    },
    optimizationResult: null,
    datasetSignals: [],
    iterations: 0,
    readyForMedia: true,
  };
}

export async function runCriticOptimizer(input: CriticInput): Promise<CriticReport> {
  if (process.env.CRITIC_ENABLED === "false") {
    console.log("[mastra] CRITIC_ENABLED=false — skipping critic optimizer");
    return bypassCriticReport(input);
  }
  const run = await mastra.getWorkflow("criticOptimizerWorkflow").createRun();
  const result = await run.start({ inputData: input });
  if (result.status !== "success") throw new Error(`Critic optimizer failed: ${result.status}`);
  return result.result as CriticReport;
}

export interface CharRefPackData {
  characterId: string;
  portraitUrl: string | null;
  referenceGridUrl: string | null;
  referenceFrameUrls: Record<string, string> | null;
  appearancePrompt: string;
}

export async function runMediaAgents(
  criticReport: CriticReport,
  projectId?: string,
  charRefPacks?: CharRefPackData[],
  existingImages?: Record<string, string>,
): Promise<MediaPackage> {
  const run = await mastra.getWorkflow("mediaAgentsWorkflow").createRun();
  const result = await run.start({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    inputData: { ...criticReport, _projectId: projectId ?? "", _charRefPacks: charRefPacks ?? [], _existingImages: existingImages ?? {} } as any,
  });
  if (result.status !== "success") throw new Error(`Media agents failed: ${result.status}`);
  return result.result as MediaPackage;
}

// ── Provider re-exports (for worker package imports) ─────────────────────────
export { byteplusImageProvider, imageProviderRouter } from "./lib/providers/index.js";

// ── Full pipeline (Brief → MediaPackage) ──────────────────────────────────────

export async function runFullPipeline(brief: Brief): Promise<MediaPackage> {
  const bible = await runStoryPlanning(brief);
  const scriptPackage = await runScriptGeneration(bible);
  const criticReport = await runCriticOptimizer({ bible, scriptPackage });
  const mediaPackage = await runMediaAgents(criticReport);
  return mediaPackage;
}
