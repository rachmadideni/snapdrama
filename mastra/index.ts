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

export async function runCriticOptimizer(input: CriticInput): Promise<CriticReport> {
  const run = await mastra.getWorkflow("criticOptimizerWorkflow").createRun();
  const result = await run.start({ inputData: input });
  if (result.status !== "success") throw new Error(`Critic optimizer failed: ${result.status}`);
  return result.result as CriticReport;
}

export async function runMediaAgents(criticReport: CriticReport): Promise<MediaPackage> {
  const run = await mastra.getWorkflow("mediaAgentsWorkflow").createRun();
  const result = await run.start({ inputData: criticReport });
  if (result.status !== "success") throw new Error(`Media agents failed: ${result.status}`);
  return result.result as MediaPackage;
}

// ── Full pipeline (Brief → MediaPackage) ──────────────────────────────────────

export async function runFullPipeline(brief: Brief): Promise<MediaPackage> {
  const bible = await runStoryPlanning(brief);
  const scriptPackage = await runScriptGeneration(bible);
  const criticReport = await runCriticOptimizer({ bible, scriptPackage });
  const mediaPackage = await runMediaAgents(criticReport);
  return mediaPackage;
}
