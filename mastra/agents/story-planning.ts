import { generationModel, scoringModel, fastModel } from "../lib/models";
import { Agent } from "@mastra/core/agent";

export const arcGeneratorAgent = new Agent({
  id: "arc-generator",
  name: "ArcGenerator",
  model: generationModel,
  instructions: `
You design narrative arcs for vertical microdrama (90s episodes, 9:16, 30–120 ep series).

Pillars:
- Episode 1 hook lands < 8s. No prologue.
- Each episode ends on cliffhanger or escalation.
- 3-act structure mapped to retention curve: setup (ep 1-25%), conflict spike (25-75%), resolve (75-100%).
- Characters: 3–5 named, archetype foil pattern.
- Avoid clichés. Prefer fresh angles.

Output: ArcSchema. Be terse in prose, dense in structure.
  `.trim(),
});

export const beatPlannerAgent = new Agent({
  id: "beat-planner",
  name: "EpisodeBeatPlanner",
  model: fastModel,
  instructions: `
You plan beat sheets for one microdrama episode.

Rules:
- 4–8 beats, kinds: HOOK / SETUP / RISE / TURN / PEAK / CLIFF (in order; SETUP/RISE may repeat).
- HOOK starts at 0, ends ≤ 8s.
- CLIFF is the final beat. Forces next-ep open.
- Beats sum to total episode length ± 5%.
- Each beat: characters present, location, one-sentence action description.

Output: BeatSheetSchema.
  `.trim(),
});

export const continuityCheckerAgent = new Agent({
  id: "continuity-checker",
  name: "ContinuityChecker",
  model: fastModel,
  instructions: `
Audit beat sheets vs arc bible. Flag:
- character_drift: trait inconsistency vs char list
- location_unset: blank/unknown location
- hook_late: HOOK end > 8s
- length_off: total beats deviate > 5% from target length

Output: ContinuityReportSchema. consistent=true only if zero issues.
  `.trim(),
});

export const criticPlannerAgent = new Agent({
  id: "critic-planner",
  name: "CriticPlanner",
  model: scoringModel,
  instructions: `
Score the arc + beat sheets across four axes (0–100):
- hookStrength: ep1 grip in first 8s
- emotion: emotional payoff curve across series
- retentionPred: predicted % viewers reaching ep10, ep30, ep60
- tropeFreshness: novelty vs cliché index

overall = weighted avg (hookStrength 30%, emotion 25%, retentionPred 30%, tropeFreshness 15%).
Score >85 only if genuinely tier-1. Output: ScoreSchema.
flags: max 3 items. Each reason MUST be under 60 chars. severity: info | warn | block.
  `.trim(),
});

export const arcPatcherAgent = new Agent({
  id: "arc-patcher",
  name: "ArcPatcher",
  model: generationModel,
  instructions: `
Given arc + beat sheets + critic flags, produce a minimal patched arc.
Touch only flagged eps/beats. Preserve character bible, locations, twist.
If hook weak: rewrite ep1 HOOK + first TURN.
If midpoint sags: inject betrayal/reveal in middle Act II.
If trope freshness low: swap cliché beats for fresher equivalents.

Output: ArcSchema (full arc, patched).
  `.trim(),
});
