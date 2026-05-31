import type { Job } from "bullmq";
import { processBrowserImageJob } from "./browser-image.job.js";
import { processPortraitGenJob } from "./portrait-gen.job.js";
import { processGridGenJob } from "./grid-gen.job.js";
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
import { saveProjectStage, loadProjectStage, upsertCharacterRefPacks, upsertClips, loadCharacterRefPacks, loadClipImages, saveClipImages } from "../db.js";

const MOCK = process.env.PIPELINE_MOCK === "true";

// ── Trace helpers ─────────────────────────────────────────────────────────────

interface TraceEvent { label: string; status: "active" | "done" | "error"; }

async function emit(job: Job, pct: number, traces: TraceEvent[]) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (job as any).updateProgress({ pct, traces });
}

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

// Load CriticReport from DB or run critic optimizer
async function getCriticReport(bible: Bible, scriptPackage: ScriptPackage, projectId: string) {
  const stored = await loadProjectStage(projectId);
  if (stored?.criticReport) {
    console.log(`[worker] resuming from DB — criticReport loaded (skip critic optimizer)`);
    return stored.criticReport as Awaited<ReturnType<typeof runCriticOptimizer>>;
  }
  return runCriticOptimizer({ bible, scriptPackage });
}

// Beat duration targets per kind (seconds)
const BEAT_DURATIONS: Record<string, number> = {
  HOOK: 8, SETUP: 9, RISE: 12, TURN: 13, PEAK: 10, CLIFF: 5,
};

function beatSheetsToClips(beatSheets: Bible["beatSheets"]) {
  const clips: Parameters<typeof upsertClips>[1] = [];
  for (const bs of beatSheets) {
    let cursor = 0;
    bs.beats.forEach((beat, idx) => {
      const kind = (beat.kind ?? "SETUP").toUpperCase();
      const duration = beat.endSec && beat.startSec
        ? beat.endSec - beat.startSec
        : BEAT_DURATIONS[kind] ?? 10;
      const startSec = beat.startSec ?? cursor;
      const endSec = beat.endSec ?? cursor + duration;
      clips.push({
        episodeNum:  bs.episodeIndex,
        clipIndex:   idx,
        beatLabel:   kind,
        startSec,
        endSec,
        durationSec: endSec - startSec,
      });
      cursor = endSec;
    });
  }
  return clips;
}

export async function processPipelineJob(
  job: Job<PipelineJobData, PipelineJobResult>,
): Promise<PipelineJobResult> {
  const { type, brief, projectId } = job.data;

  console.log(`[worker] job ${job.id} type=${type} project=${projectId} started`);

  if (MOCK) return mockPipeline(job, type);

  switch (type) {
    case "story": {
      await emit(job, 10, [{ label: "Generating narrative arc", status: "active" }]);
      const bible = await runStoryPlanning(brief);
      await emit(job, 70, [
        { label: "Generating narrative arc", status: "done" },
        { label: "Scoring & critic pass", status: "done" },
        { label: "Seeding characters & clips", status: "active" },
      ]);
      await saveProjectStage(projectId, {
        status: "story_done",
        arc: bible.arc,
        beatSheets: bible.beatSheets,
        title: bible.arc.title,
        theme: bible.arc.theme,
        hook:  bible.arc.hookPremise,
        twist: bible.arc.twist,
      });
      if (bible.arc.characters?.length) {
        await upsertCharacterRefPacks(projectId, bible.arc.characters);
      }
      const clipRows = beatSheetsToClips(bible.beatSheets);
      if (clipRows.length) await upsertClips(projectId, clipRows);
      await emit(job, 100, [
        { label: "Generating narrative arc", status: "done" },
        { label: "Scoring & critic pass", status: "done" },
        { label: "Seeding characters & clips", status: "done" },
      ]);
      console.log(`[worker] story done — score ${bible.finalScore.overall}`);
      return {
        type, status: "success", projectId,
        bible: { arc: bible.arc as Record<string, unknown> },
      };
    }

    case "script": {
      await emit(job, 10, [{ label: "Loading story arc", status: "active" }]);
      const bible = await getBible(brief, projectId);
      await emit(job, 40, [
        { label: "Story arc ready", status: "done" },
        { label: "Writing episode scripts", status: "active" },
      ]);
      const pkg = await runScriptGeneration(bible);
      await emit(job, 90, [
        { label: "Story arc ready", status: "done" },
        { label: "Writing episode scripts", status: "done" },
        { label: "Saving to database", status: "active" },
      ]);
      await saveProjectStage(projectId, {
        status: "script_done",
        arc: bible.arc,
        beatSheets: bible.beatSheets,
        voiceProfiles: pkg.charVoiceProfiles,
        scripts: pkg.scripts,
        title: bible.arc.title,
        theme: bible.arc.theme,
        hook:  bible.arc.hookPremise,
        twist: bible.arc.twist,
      });
      await emit(job, 100, [
        { label: "Story arc ready", status: "done" },
        { label: "Writing episode scripts", status: "done" },
        { label: "Saving to database", status: "done" },
      ]);
      console.log(`[worker] script done — avgScore ${pkg.batchScore.avgOverall}`);
      return {
        type, status: "success", projectId,
        bible: { arc: bible.arc as Record<string, unknown> },
      };
    }

    case "critic": {
      await emit(job, 10, [{ label: "Loading story arc", status: "active" }]);
      const bible = await getBible(brief, projectId);
      await emit(job, 30, [
        { label: "Story arc ready", status: "done" },
        { label: "Loading scripts", status: "active" },
      ]);
      const scriptPackage = await getScriptPackage(bible, projectId);
      await emit(job, 60, [
        { label: "Story arc ready", status: "done" },
        { label: "Scripts ready", status: "done" },
        { label: "Running critic & retention model", status: "active" },
      ]);
      const report = await runCriticOptimizer({ bible, scriptPackage });
      await saveProjectStage(projectId, {
        status: "critic_done",
        criticReport: report,
      });
      if (bible.arc.characters?.length) {
        await upsertCharacterRefPacks(projectId, bible.arc.characters);
      }
      await emit(job, 100, [
        { label: "Story arc ready", status: "done" },
        { label: "Scripts ready", status: "done" },
        { label: "Running critic & retention model", status: "done" },
      ]);
      console.log(`[worker] critic done — quality ${report.qualityScore.overall} readyForMedia=${report.readyForMedia}`);
      return {
        type, status: "success", projectId,
        bible: { arc: bible.arc as Record<string, unknown> },
      };
    }

    case "media": {
      await emit(job, 5,  [{ label: "Loading story arc", status: "active" }]);
      const bible = await getBible(brief, projectId);
      await emit(job, 20, [
        { label: "Story arc ready", status: "done" },
        { label: "Loading scripts", status: "active" },
      ]);
      const scriptPackage = await getScriptPackage(bible, projectId);
      await emit(job, 40, [
        { label: "Story arc ready", status: "done" },
        { label: "Scripts ready", status: "done" },
        { label: "Running critic", status: "active" },
      ]);
      const report = await getCriticReport(bible, scriptPackage, projectId);
      if (bible.arc.characters?.length) {
        await upsertCharacterRefPacks(projectId, bible.arc.characters);
      }
      const clipRows = beatSheetsToClips(bible.beatSheets);
      if (clipRows.length) await upsertClips(projectId, clipRows);
      await emit(job, 60, [
        { label: "Story arc ready", status: "done" },
        { label: "Scripts ready", status: "done" },
        { label: "Critic scored", status: "done" },
        { label: "Generating scene images", status: "active" },
      ]);
      const charRefPackRows = await loadCharacterRefPacks(projectId);

      // Gate: warn or throw if char refs are not ready.
      // CHAR_REF_GATE=strict → throw (prevents wasting image gen budget).
      // Default: warn and proceed with T2I fallback for unready chars.
      const missingPortrait = charRefPackRows.filter((p) => !p.portraitUrl);
      const notApproved     = charRefPackRows.filter((p) => p.portraitUrl && !p.approved);
      if (missingPortrait.length > 0 || notApproved.length > 0) {
        const ids = [
          ...missingPortrait.map((p) => `${p.characterId}(no-portrait)`),
          ...notApproved.map((p) => `${p.characterId}(not-approved)`),
        ].join(", ");
        if (process.env.CHAR_REF_GATE === "strict") {
          throw new Error(`[media] char refs not ready — abort to prevent T2I waste: ${ids}`);
        }
        console.warn(`[media] char ref gate: ${missingPortrait.length + notApproved.length} not ready — T2I fallback for: ${ids}`);
      }

      // Warn if grids missing — I2I still works via portraitUrl fallback, but consistency is lower.
      const missingGrid = charRefPackRows.filter((p) => p.portraitUrl && !p.referenceGridUrl);
      if (missingGrid.length > 0) {
        console.warn(`[media] ${missingGrid.length} char(s) have portrait but no reference grid — using portrait as single I2I ref: ${missingGrid.map((p) => p.characterId).join(", ")}`);
      }

      const charRefPacks = charRefPackRows.map((p) => ({
        characterId:        p.characterId,
        portraitUrl:        p.portraitUrl,
        referenceGridUrl:   p.referenceGridUrl,
        referenceFrameUrls: p.referenceFrameUrls as Record<string, string> | null,
        appearancePrompt:   p.appearancePrompt,
      }));
      const existingImages = await loadClipImages(projectId);
      const media = await runMediaAgents(report, projectId, charRefPacks, existingImages);
      if (media.episodeImages?.length) {
        await saveClipImages(projectId, media.episodeImages);
      }
      await saveProjectStage(projectId, { status: "media_done" });
      await emit(job, 100, [
        { label: "Story arc ready", status: "done" },
        { label: "Scripts ready", status: "done" },
        { label: "Critic scored", status: "done" },
        { label: "Scene images generated", status: "done" },
        { label: "Manifest built", status: "done" },
      ]);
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
      if (bible.arc.characters?.length) {
        await upsertCharacterRefPacks(projectId, bible.arc.characters);
      }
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

    case "portrait-gen": {
      return processPortraitGenJob(job);
    }

    case "grid-gen": {
      return processGridGenJob(job);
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
