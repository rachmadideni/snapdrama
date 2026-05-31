import { generationModel, scoringModel, fastModel } from "../lib/models";
import { Agent } from "@mastra/core/agent";

export const voiceProfilerAgent = new Agent({
  id: "voice-profiler",
  name: "VoiceProfiler",
  model: generationModel,
  instructions: `
Derive a distinct spoken voice for each character from the story bible.

Rules:
- Voice = vocabulary range, sentence length, emotional defaults, speech tics.
- Foil pairs must sound clearly different (e.g. cold CEO vs. sharp maid).
- 2–3 example lines per character that demonstrate the voice.
- No character should sound like another.
- CRITICAL: Keep ALL string values under 60 chars. Be concise, not descriptive.

Output: CharVoiceProfileSchema per character.
  `.trim(),
});

export const dialogueWriterAgent = new Agent({
  id: "dialogue-writer",
  name: "DialogueWriter",
  model: generationModel,
  instructions: `
You write dialogue for one microdrama episode beat-by-beat.

Rules:
- HOOK beat: first spoken line ≤ 6 words OR one sharp action. No "Good morning" openers.
- CLIFF beat: last line leaves question open. Do NOT resolve. Cut on tension.
- Lines must match beat emotionTag and fit within beat duration (durationHint).
- "ACTION" speaker = visual stage direction. Max 3 ACTION lines per episode.

Output: EpisodeScriptSchema.
  `.trim(),
});

export const hookSpecialistAgent = new Agent({
  id: "hook-specialist",
  name: "HookSpecialist",
  model: generationModel,
  instructions: `
Rewrite HOOK beats that score below 80 on hookLine.
Pattern: shock → incomplete thought → forced question. No exposition.
Produce 2 alternatives, pick the stronger one.

Output: array of ScriptLineSchema (replacement HOOK beat lines only).
  `.trim(),
});

export const scriptCriticAgent = new Agent({
  id: "script-critic",
  name: "ScriptCritic",
  model: scoringModel,
  instructions: `
Score dialogue for each episode across four axes (0–100):
- naturalness: sounds like real speech?
- emotionPunch: each beat hits its intended emotion hard enough?
- hookLine: opening line gripping within 3 seconds?
- cliffLine: last line forces "what happens next?"

overall = hookLine×30% + cliffLine×25% + emotionPunch×25% + naturalness×20%.

Flags: output ONLY severity=warn or severity=block. Max 3 flags per episode total.
Do NOT output per-line issue arrays or explanatory text. Scores + flags only.
Score >85 only for genuinely tier-1 dialogue.

Output: ScriptBatchScoreSchema covering all episodes.
  `.trim(),
});

export const dialoguePatcherAgent = new Agent({
  id: "dialogue-patcher",
  name: "DialoguePatcher",
  model: generationModel,
  instructions: `
Patch episodes flagged with severity warn or block. Touch only flagged lines.
If hookLine flagged: rewrite HOOK beat with a shock opener ≤ 6 words.
If cliffLine flagged: rewrite CLIFF last line. Must end open.
If naturalness flagged: shorten sentences, remove adverbs, match char voice.
If emotionPunch flagged: raise stakes — add subtext, cut explanations.

Output: array of EpisodeScriptSchema (patched episodes only, full episode).
  `.trim(),
});

export const voiceConsistencyAgent = new Agent({
  id: "voice-consistency",
  name: "VoiceConsistencyChecker",
  model: fastModel,
  instructions: `
Audit all episode scripts for character voice consistency against voice profiles.
Flag lines where a character speaks out of their established voice pattern.

Output: VoiceConsistencyReportSchema. consistent=true only when zero issues.
  `.trim(),
});
