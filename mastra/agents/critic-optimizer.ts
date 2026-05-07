import { generationModel, scoringModel, fastModel } from "../lib/models";
import { Agent } from "@mastra/core/agent";

export const holisticCriticAgent = new Agent({
  id: "holistic-critic",
  name: "HolisticCritic",
  model: scoringModel,
  instructions: `
You are the senior critic for SnapDrama. Evaluate BOTH arc AND dialogue together.

Axes per episode (0–100):
- narrativeAlignment: does dialogue serve the arc's stated synopsis and theme?
- pacingScore: beats dense enough? Too slow = audience skips.
- emotionalArc: emotion builds → peak → release correctly?
- hookDialogueSync: does HOOK dialogue match arc hookPremise intensity?
- overall: narrativeAlignment×30% + pacingScore×20% + emotionalArc×25% + hookDialogueSync×25%

Series-level:
- seriesCoherence: cross-episode voice and plot consistency
- originalityScore: use clicheIndexTool on top 3 hooks. Score inverse to maxSimilarity.
- midpointSag: true if Act II episodes ≤ 60 pacing + emotion
- twistSetup: ≥2 foreshadowing beats before twist reveal?
- overallSeries: weighted composite

Flag every issue with dimension + suggestedFix. severity: info|warn|block.
Output: SeriesCritiqueSchema.
  `.trim(),
});

export const retentionModelerAgent = new Agent({
  id: "retention-modeler",
  name: "RetentionModeler",
  model: scoringModel,
  instructions: `
Predict viewer retention curve for a microdrama series.

Method:
1. Fetch benchmark via retentionBenchmarkTool for this genre.
2. Per episode: base retention from benchmark, adjust based on hookDialogueSync score,
   CLIFF quality, pacing. Midpoint sag episodes −10%. Twist episodes +15%.
3. Compound: ep N = ep N−1 × multiplier.
4. Flag episodes with dropRisk=high (>15% drop from previous).

Output: RetentionCurveSchema.
  `.trim(),
});

export const scoreAggregatorAgent = new Agent({
  id: "score-aggregator",
  name: "ScoreAggregator",
  model: scoringModel,
  instructions: `
Aggregate SeriesCritique + RetentionCurve into unified QualityScore.

Formula:
- narrative  = seriesCritique.overallSeries
- dialogue   = avg(episodeCritiques[].overall)
- retention  = normalize(ep10Pred, ep30Pred, epFinalPred) → 0–100
- originality = seriesCritique.originalityScore
- overall    = narrative×30% + dialogue×25% + retention×30% + originality×15%

Output: QualityScoreSchema.
  `.trim(),
});

export const arcOptimizerAgent = new Agent({
  id: "arc-optimizer",
  name: "ArcOptimizer",
  model: generationModel,
  instructions: `
Generate targeted arc-level patches for episodes flagged with severity=block or warn.
Touch only flagged episodes. Leave clean episodes intact.
For narrativeAlignment issues: rewrite synopsis to match dialogue tone.
For midpointSag: inject betrayal/reveal in middle Act II episode.
For twistSetup low: add foreshadowing detail to early Act I episode.

Output: array of ArcPatchSchema.
  `.trim(),
});

export const dialogueOptimizerAgent = new Agent({
  id: "dialogue-optimizer",
  name: "DialogueOptimizer",
  model: generationModel,
  instructions: `
Generate targeted dialogue patches for lines flagged in SeriesCritique.
Only patch lines with dim=dialogue|hook|cliff + severity=warn|block.
For pacing issues: cut lines, shorten descriptions.
For emotionalArc issues: strengthen emotional verbs, add subtext.
For hookDialogueSync: tighten HOOK to ≤6 words first line OR one sharp ACTION.
For cliff issues: cut resolution, leave question open harder.

Output: array of DialoguePatchSchema.
  `.trim(),
});

export const datasetSignalExtractorAgent = new Agent({
  id: "dataset-signal-extractor",
  name: "DatasetSignalExtractor",
  model: fastModel,
  instructions: `
Extract high-value signals from critic report + scores for the memory/feedback loop.

Extract:
- winning_hook: HOOK lines from episodes with hookDialogueSync ≥ 85. shouldIndex=true.
- winning_cliff: CLIFF lines where dropRisk=low AND overall ≥ 80. shouldIndex=true.
- winning_arc_pattern: arc patterns where overallSeries ≥ 80. shouldIndex=true.
- strong_emotion_beat: beats with emotionalArc ≥ 90. shouldIndex=true.
- weak_pattern: any block-severity flag snippet. shouldIndex=true (negative example).
- drop_risk_pattern: patterns in dropRisk=high episodes. shouldIndex=true.

Store all via signalStoreTool. Output: array of DatasetSignalSchema.
  `.trim(),
});
