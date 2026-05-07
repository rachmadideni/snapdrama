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
import type { PipelineJobData, PipelineJobResult } from "../queues.js";
import { saveProjectStage, loadProjectStage } from "../db.js";

const MOCK = process.env.PIPELINE_MOCK === "true";

async function mockPipeline(
  job: Job<PipelineJobData, PipelineJobResult>,
  type: string,
): Promise<PipelineJobResult> {
  console.log(`[worker] MOCK mode — skipping LLM, returning stub data`);
  for (let p = 10; p <= 100; p += 10) {
    await job.updateProgress(p);
    await new Promise((r) => setTimeout(r, 300));
  }
  return {
    type: type as PipelineJobResult["type"],
    status: "success",
    manifestUrl: "https://mock.example.com/manifest.json",
  };
}

// Load Bible from DB or run story planning — avoids re-running expensive stage
async function getBible(brief: PipelineJobData["brief"], projectId: string): Promise<Bible> {
  const stored = await loadProjectStage(projectId);
  if (stored?.arc && stored?.beatSheets) {
    console.log(`[worker] resuming from DB — bible loaded (skip story planning)`);
    return {
      brief,
      arc: stored.arc as Bible["arc"],
      beatSheets: stored.beatSheets as Bible["beatSheets"],
      finalScore: { hookStrength: 80, emotion: 80, retentionPred: 80, tropeFreshness: 80, overall: 80, flags: [] },
      iterations: 1,
    };
  }
  return runStoryPlanning(brief);
}

// Load ScriptPackage from DB or run script generation
async function getScriptPackage(bible: Bible, projectId: string): Promise<ScriptPackage> {
  const stored = await loadProjectStage(projectId);
  if (stored?.scripts && stored?.voiceProfiles) {
    console.log(`[worker] resuming from DB — scripts loaded (skip script generation)`);
    return {
      bible,
      charVoiceProfiles: stored.voiceProfiles as ScriptPackage["charVoiceProfiles"],
      scripts: stored.scripts as ScriptPackage["scripts"],
      batchScore: { scores: [], avgOverall: 80, weakEpisodes: [] },
      iterations: 1,
    };
  }
  return runScriptGeneration(bible);
}

export async function processPipelineJob(
  job: Job<PipelineJobData, PipelineJobResult>,
): Promise<PipelineJobResult> {
  const { type, brief, projectId } = job.data;

  console.log(`[worker] job ${job.id} type=${type} project=${projectId} started`);

  if (MOCK) return mockPipeline(job, type);

  switch (type) {
    case "story": {
      await job.updateProgress(10);
      const bible = await runStoryPlanning(brief);
      await saveProjectStage(projectId, {
        status: "story_done",
        arc: bible.arc,
        beatSheets: bible.beatSheets,
      });
      await job.updateProgress(100);
      console.log(`[worker] story done — score ${bible.finalScore.overall}`);
      return {
        type, status: "success", projectId,
        bible: { arc: bible.arc as Record<string, unknown> },
      };
    }

    case "script": {
      await job.updateProgress(10);
      const bible = await getBible(brief, projectId);
      await job.updateProgress(40);
      const pkg = await runScriptGeneration(bible);
      await saveProjectStage(projectId, {
        status: "script_done",
        arc: bible.arc,
        beatSheets: bible.beatSheets,
        voiceProfiles: pkg.charVoiceProfiles,
        scripts: pkg.scripts,
      });
      await job.updateProgress(100);
      console.log(`[worker] script done — avgScore ${pkg.batchScore.avgOverall}`);
      return {
        type, status: "success", projectId,
        bible: { arc: bible.arc as Record<string, unknown> },
      };
    }

    case "critic": {
      await job.updateProgress(10);
      const bible = await getBible(brief, projectId);
      await job.updateProgress(30);
      const scriptPackage = await getScriptPackage(bible, projectId);
      await job.updateProgress(60);
      const report = await runCriticOptimizer({ bible, scriptPackage });
      await saveProjectStage(projectId, {
        status: "critic_done",
        criticReport: report,
      });
      await job.updateProgress(100);
      console.log(`[worker] critic done — quality ${report.qualityScore.overall} readyForMedia=${report.readyForMedia}`);
      return {
        type, status: "success", projectId,
        bible: { arc: bible.arc as Record<string, unknown> },
      };
    }

    case "media": {
      await job.updateProgress(5);
      const bible = await getBible(brief, projectId);
      await job.updateProgress(20);
      const scriptPackage = await getScriptPackage(bible, projectId);
      await job.updateProgress(40);
      const report = await runCriticOptimizer({ bible, scriptPackage });
      await job.updateProgress(60);
      const media = await runMediaAgents(report);
      await saveProjectStage(projectId, { status: "media_done" });
      await job.updateProgress(100);
      console.log(`[worker] media done — manifest ${media.manifest.manifestUrl}`);
      return {
        type, status: "success", projectId,
        manifestUrl: media.manifest.manifestUrl,
        bible: { arc: bible.arc as Record<string, unknown> },
      };
    }

    case "inject-arc": {
      const { arc } = job.data;
      if (!arc) throw new Error("inject-arc job missing arc data");
      await job.updateProgress(10);
      const bible = await runStoryPlanningFromArc({ brief, arc });
      const pkg = await runScriptGeneration(bible);
      await saveProjectStage(projectId, {
        status: "script_done",
        arc: bible.arc,
        beatSheets: bible.beatSheets,
        voiceProfiles: pkg.charVoiceProfiles,
        scripts: pkg.scripts,
      });
      await job.updateProgress(100);
      console.log(`[worker] inject-arc done — avgScore ${pkg.batchScore.avgOverall}`);
      return { type, status: "success", projectId };
    }

    case "inject-beats": {
      const { arc, beatSheets } = job.data;
      if (!arc || !beatSheets?.length) throw new Error("inject-beats job missing arc/beatSheets");
      const bible: Bible = {
        brief, arc, beatSheets,
        finalScore: { hookStrength: 80, emotion: 80, retentionPred: 80, tropeFreshness: 80, overall: 80, flags: [] },
        iterations: 1,
      };
      await job.updateProgress(10);
      const pkg = await runScriptGeneration(bible);
      await saveProjectStage(projectId, {
        status: "script_done",
        arc: bible.arc,
        beatSheets: bible.beatSheets,
        voiceProfiles: pkg.charVoiceProfiles,
        scripts: pkg.scripts,
      });
      await job.updateProgress(100);
      console.log(`[worker] inject-beats done — avgScore ${pkg.batchScore.avgOverall}`);
      return { type, status: "success", projectId };
    }

    case "save-manual": {
      const { arc, beatSheets, voiceProfiles, scripts } = job.data;
      if (!arc || !beatSheets?.length || !voiceProfiles?.length || !scripts?.length)
        throw new Error("save-manual job missing required fields");
      await saveProjectStage(projectId, {
        status: "script_done",
        arc, beatSheets, voiceProfiles, scripts,
      });
      await job.updateProgress(100);
      console.log(`[worker] save-manual done — ${scripts.length} episodes`);
      return { type, status: "success", projectId };
    }

    case "inject-voices": {
      const { arc, beatSheets, voiceProfiles } = job.data;
      if (!arc || !beatSheets?.length || !voiceProfiles?.length) throw new Error("inject-voices job missing arc/beatSheets/voiceProfiles");
      const bible: Bible = {
        brief, arc, beatSheets,
        finalScore: { hookStrength: 80, emotion: 80, retentionPred: 80, tropeFreshness: 80, overall: 80, flags: [] },
        iterations: 1,
      };
      await job.updateProgress(10);
      const pkg = await runScriptGenerationFromVoices({ bible, charVoiceProfiles: voiceProfiles });
      await saveProjectStage(projectId, {
        status: "script_done",
        voiceProfiles: pkg.charVoiceProfiles,
        scripts: pkg.scripts,
      });
      await job.updateProgress(100);
      console.log(`[worker] inject-voices done — avgScore ${pkg.batchScore.avgOverall}`);
      return { type, status: "success", projectId };
    }

    case "browser-image-gen": {
      return processBrowserImageJob(job);
    }

    case "full":
    default: {
      await job.updateProgress(5);
      const media = await runFullPipeline(brief);
      await saveProjectStage(projectId, { status: "media_done" });
      await job.updateProgress(100);
      console.log(`[worker] full pipeline done — ${media.manifest.totalEpisodes} eps`);
      return { type, status: "success", projectId, manifestUrl: media.manifest.manifestUrl };
    }
  }
}
