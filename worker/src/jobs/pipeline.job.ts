import type { Job } from "bullmq";
import { processBrowserImageJob } from "./browser-image.job.js";
import {
  runFullPipeline,
  runStoryPlanning,
  runStoryPlanningFromArc,
  runScriptGeneration,
  runScriptGenerationFromVoices,
  runCriticOptimizer,
  runMediaAgents,
} from "@snapdrama/mastra-pipeline";
import type { Bible, ScriptPackage } from "@snapdrama/mastra-pipeline";
import type { PipelineJobData, PipelineJobResult } from "../queues";

const MOCK = process.env.PIPELINE_MOCK === "true";

async function mockPipeline(
  job: Job<PipelineJobData, PipelineJobResult>,
  type: string,
): Promise<PipelineJobResult> {
  console.log(`[worker] MOCK mode — skipping LLM, returning stub data`);
  for (let p = 10; p <= 100; p += 10) {
    await job.updateProgress(p);
    await new Promise((r) => setTimeout(r, 300)); // simulate progress
  }
  return { type: type as PipelineJobResult["type"], status: "success", manifestUrl: "https://mock.example.com/manifest.json" };
}

export async function processPipelineJob(
  job: Job<PipelineJobData, PipelineJobResult>,
): Promise<PipelineJobResult> {
  const { type, brief } = job.data;

  console.log(`[worker] job ${job.id} type=${type} started`);

  if (MOCK) return mockPipeline(job, type);

  switch (type) {
    case "story": {
      await job.updateProgress(10);
      const bible = await runStoryPlanning(brief);
      await job.updateProgress(100);
      console.log(`[worker] story done — score ${bible.finalScore.overall}`);
      return { type, status: "success" };
    }

    case "script": {
      await job.updateProgress(10);
      const bible = await runStoryPlanning(brief);
      await job.updateProgress(40);
      const pkg = await runScriptGeneration(bible);
      await job.updateProgress(100);
      console.log(`[worker] script done — avgScore ${pkg.batchScore.avgOverall}`);
      return { type, status: "success" };
    }

    case "critic": {
      await job.updateProgress(10);
      const bible = await runStoryPlanning(brief);
      await job.updateProgress(30);
      const scriptPackage = await runScriptGeneration(bible);
      await job.updateProgress(60);
      const report = await runCriticOptimizer({ bible, scriptPackage });
      await job.updateProgress(100);
      console.log(`[worker] critic done — quality ${report.qualityScore.overall} readyForMedia=${report.readyForMedia}`);
      return { type, status: "success" };
    }

    case "media": {
      await job.updateProgress(5);
      const bible = await runStoryPlanning(brief);
      await job.updateProgress(20);
      const scriptPackage = await runScriptGeneration(bible);
      await job.updateProgress(40);
      const report = await runCriticOptimizer({ bible, scriptPackage });
      await job.updateProgress(60);
      const media = await runMediaAgents(report);
      await job.updateProgress(100);
      console.log(`[worker] media done — manifest ${media.manifest.manifestUrl}`);
      return { type, status: "success", manifestUrl: media.manifest.manifestUrl };
    }

    case "inject-arc": {
      const { arc } = job.data;
      if (!arc) throw new Error("inject-arc job missing arc data");
      await job.updateProgress(10);
      const bible = await runStoryPlanningFromArc({ brief, arc });
      await job.updateProgress(50);
      const pkg = await runScriptGeneration(bible);
      await job.updateProgress(100);
      console.log(`[worker] inject-arc done — avgScore ${pkg.batchScore.avgOverall}`);
      return { type, status: "success" };
    }

    case "inject-beats": {
      const { arc, beatSheets } = job.data;
      if (!arc || !beatSheets?.length) throw new Error("inject-beats job missing arc/beatSheets");
      // Construct Bible from injected arc + beat sheets (skip arc gen + beat planning)
      const bible: Bible = {
        brief,
        arc,
        beatSheets,
        finalScore: { hookStrength: 80, emotion: 80, retentionPred: 80, tropeFreshness: 80, overall: 80, flags: [] },
        iterations: 1,
      };
      await job.updateProgress(10);
      const pkg = await runScriptGeneration(bible);
      await job.updateProgress(100);
      console.log(`[worker] inject-beats done — avgScore ${pkg.batchScore.avgOverall}`);
      return { type, status: "success" };
    }

    case "save-manual": {
      // No LLM — all steps were done manually (ChatGPT). Just persist the complete package.
      const { arc, beatSheets, voiceProfiles, scripts } = job.data;
      if (!arc || !beatSheets?.length || !voiceProfiles?.length || !scripts?.length)
        throw new Error("save-manual job missing required fields");
      const bible: Bible = {
        brief,
        arc,
        beatSheets,
        finalScore: { hookStrength: 80, emotion: 80, retentionPred: 80, tropeFreshness: 80, overall: 80, flags: [] },
        iterations: 1,
      };
      const pkg: ScriptPackage = {
        bible,
        charVoiceProfiles: voiceProfiles,
        scripts,
        batchScore: { scores: [], avgOverall: 80, weakEpisodes: [] },
        iterations: 1,
      };
      await job.updateProgress(50);
      // TODO: persist pkg to DB
      console.log(`[worker] save-manual done — ${scripts.length} episodes`);
      await job.updateProgress(100);
      return { type, status: "success" };
    }

    case "inject-voices": {
      const { arc, beatSheets, voiceProfiles } = job.data;
      if (!arc || !beatSheets?.length || !voiceProfiles?.length) throw new Error("inject-voices job missing arc/beatSheets/voiceProfiles");
      const bible: Bible = {
        brief,
        arc,
        beatSheets,
        finalScore: { hookStrength: 80, emotion: 80, retentionPred: 80, tropeFreshness: 80, overall: 80, flags: [] },
        iterations: 1,
      };
      await job.updateProgress(10);
      const pkg = await runScriptGenerationFromVoices({ bible, charVoiceProfiles: voiceProfiles });
      await job.updateProgress(100);
      console.log(`[worker] inject-voices done — avgScore ${pkg.batchScore.avgOverall}`);
      return { type, status: "success" };
    }

    case "browser-image-gen": {
      return processBrowserImageJob(job);
    }

    case "full":
    default: {
      await job.updateProgress(5);
      const media = await runFullPipeline(brief);
      await job.updateProgress(100);
      console.log(`[worker] full pipeline done — ${media.manifest.totalEpisodes} eps`);
      return { type, status: "success", manifestUrl: media.manifest.manifestUrl };
    }
  }
}
