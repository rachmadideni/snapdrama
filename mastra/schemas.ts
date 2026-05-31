import { z } from "zod";

// ════════════════════════════════════════════════════════════════
// STORY / PLANNING
// ════════════════════════════════════════════════════════════════

export const BriefSchema = z.object({
  logline: z.string().min(20).max(500),
  genre: z.enum(["romance", "revenge", "mystery", "thriller", "comedy", "fantasy"]),
  tone: z.enum(["dramatic", "campy", "dark", "uplifting", "tragic"]),
  audience: z.string(),
  language: z.enum(["en", "id", "zh", "es"]),
  episodes: z.number().int().min(1).max(120),
  episodeLengthSec: z.number().int().min(30).max(300),
  format: z.enum(["9:16", "16:9", "1:1"]),
  hooksNeeded: z.array(z.enum(["cliffhanger", "plot_twist", "mystery", "romance_tension"])),
  references: z.array(z.string()).default([]),
});
export type Brief = z.infer<typeof BriefSchema>;

export const CharacterSchema = z.object({
  name: z.string(),
  // accept "role" or "archetype" from LLM, normalize to "role"
  role: z.string().optional(),
  archetype: z.string().optional(),
  age: z.coerce.number().int().optional().catch(undefined),
  // accept missing traits from LLM
  traits: z.array(z.string()).optional().default([]),
}).transform((c) => ({
  name: c.name,
  role: c.role ?? c.archetype ?? "character",
  age: c.age,
  traits: c.traits ?? [],
}));

const ActLabelSchema = z.union([
  z.enum(["I", "II", "III"]),
  z.number().transform((n) => (["I", "II", "III"][n - 1] ?? "I") as "I" | "II" | "III"),
  z.string().transform((s) => {
    const map: Record<string, "I" | "II" | "III"> = {
      "1": "I", "2": "II", "3": "III",
      "act 1": "I", "act 2": "II", "act 3": "III",
    };
    return map[s.toLowerCase()] ?? "I";
  }),
]);

export const ActSchema = z.object({
  act: ActLabelSchema,
  episodeRange: z.union([
    z.tuple([z.number().int(), z.number().int()]),
    z.object({ start: z.number().int(), end: z.number().int() })
      .transform((r) => [r.start, r.end] as [number, number]),
  ]).optional().default([1, 20] as [number, number]),
  summary: z.string().optional().default(""),
});

export const EpisodeStubSchema = z.object({
  index: z.coerce.number().int().min(1).optional(),
  episodeNumber: z.coerce.number().int().optional(),
  number: z.coerce.number().int().optional(),
  title: z.string(),
  synopsis: z.string().optional().default(""),
  description: z.string().optional(),
  act: ActLabelSchema.optional().default("I"),
}).transform((e) => ({
  index: e.index ?? e.episodeNumber ?? e.number ?? 1,
  title: e.title,
  synopsis: e.synopsis ?? e.description ?? "",
  act: e.act ?? "I" as "I" | "II" | "III",
}));

export const ArcSchema = z.object({
  title: z.string(),
  theme: z.string(),
  hookPremise: z.string(),
  twist: z.string(),
  characters: z.array(CharacterSchema).min(2),
  locations: z.array(z.string()).min(1),
  acts: z.array(ActSchema).min(1),
  episodes: z.array(EpisodeStubSchema),
});
export type Arc = z.infer<typeof ArcSchema>;

export const BeatKindSchema = z.enum(["HOOK", "SETUP", "RISE", "TURN", "PEAK", "CLIFF"]);

const BeatKindLenientSchema = z.union([
  BeatKindSchema,
  z.string().transform((s) => {
    const upper = s.toUpperCase();
    if (upper.includes("HOOK") || upper.includes("OPEN")) return "HOOK" as const;
    if (upper.includes("SETUP") || upper.includes("INTRO") || upper.includes("ESTABLISH")) return "SETUP" as const;
    if (upper.includes("RISE") || upper.includes("BUILD") || upper.includes("ESCALAT")) return "RISE" as const;
    if (upper.includes("TURN") || upper.includes("TWIST") || upper.includes("REVEAL")) return "TURN" as const;
    if (upper.includes("PEAK") || upper.includes("CLIMAX") || upper.includes("CRISIS")) return "PEAK" as const;
    if (upper.includes("CLIFF") || upper.includes("END") || upper.includes("CLOSE")) return "CLIFF" as const;
    return "SETUP" as const;
  }),
]);

export const BeatSchema = z.object({
  kind: BeatKindLenientSchema.optional().default("SETUP"),
  type: z.string().optional(),
  beatType: z.string().optional(),
  startSec: z.coerce.number().optional(),
  start: z.coerce.number().optional(),
  endSec: z.coerce.number().optional(),
  end: z.coerce.number().optional(),
  description: z.string().optional(),
  action: z.string().optional(),
  event: z.string().optional(),
  content: z.string().optional(),
  characters: z.union([
    z.array(z.string()),
    z.string().transform((s) => s.split(/,\s*/)),
  ]).optional().default([]),
  location: z.string().optional().default(""),
}).transform((b) => {
  const kind = (() => {
    if (b.kind && b.kind !== "SETUP") return b.kind;
    const typeStr = b.type ?? b.beatType ?? "";
    return BeatKindLenientSchema.parse(typeStr || "SETUP");
  })();
  const description = b.description ?? b.action ?? b.event ?? b.content ?? `${kind} beat`;
  return {
    kind,
    startSec: b.startSec ?? b.start ?? 0,
    endSec: b.endSec ?? b.end ?? 15,
    description,
    characters: b.characters ?? [],
    location: b.location ?? "",
  };
});

export const BeatSheetSchema = z.object({
  episodeIndex: z.coerce.number().int().optional().default(1),
  episodeTitle: z.string().optional().default(""),
  // filter out string/null entries model sometimes inserts between beat objects
  beats: z.array(z.union([BeatSchema, z.string(), z.null()]))
    .transform((arr) => arr.filter((b): b is z.infer<typeof BeatSchema> => typeof b === "object" && b !== null))
    .pipe(z.array(BeatSchema).min(1)),
});
export type BeatSheet = z.infer<typeof BeatSheetSchema>;

const RetentionPredSchema = z.union([
  z.number(),
  z.array(z.number()).transform((arr) =>
    arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 70
  ),
  z.object({
    ep10: z.number().optional(), ep30: z.number().optional(), ep60: z.number().optional(),
    overall: z.number().optional(), average: z.number().optional(),
  }).transform((o) => {
    const vals = [o.ep10, o.ep30, o.ep60, o.overall, o.average].filter((v): v is number => v != null);
    return vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 70;
  }),
]);

const ScoreFlagSchema = z.object({
  severity:    z.enum(["info", "warn", "block"]).optional(),
  type:        z.string().optional(),
  episodeIndex: z.coerce.number().int().optional(),
  // LLM aliases for episodeIndex
  relatedEps:  z.union([z.array(z.coerce.number()), z.coerce.number()]).optional(),
  beatIndex:   z.coerce.number().int().optional(),
  // LLM aliases for beat reference
  relatedBeats: z.array(z.string()).optional(),
  // All reason aliases
  reason:  z.string().optional(),
  detail:  z.string().optional(),
  message: z.string().optional(),
  issue:   z.string().optional(),
}).transform((f) => {
  const epIdx = f.episodeIndex
    ?? (Array.isArray(f.relatedEps) ? f.relatedEps[0] : f.relatedEps)
    ?? undefined;
  return {
    severity: (f.severity ?? (f.type === "warn" ? "warn" : f.type === "block" ? "block" : "info")) as "info" | "warn" | "block",
    episodeIndex: typeof epIdx === "number" ? epIdx : undefined,
    beatIndex: f.beatIndex,
    reason: (f.reason ?? f.issue ?? f.detail ?? f.message ?? "").slice(0, 120),
  };
});

export const ScoreSchema = z.object({
  hookStrength: z.coerce.number().min(0).max(100).optional().default(70),
  emotion: z.coerce.number().min(0).max(100).optional().default(70),
  retentionPred: RetentionPredSchema.optional().default(70),
  tropeFreshness: z.coerce.number().min(0).max(100).optional().default(70),
  overall: z.coerce.number().min(0).max(100).optional().default(70),
  flags: z.union([
    z.array(z.union([
      ScoreFlagSchema,
      z.string().transform((s) => ({ severity: "info" as const, reason: s })),
      z.null().transform(() => null),
    ])).transform((arr) => arr.filter((f): f is z.infer<typeof ScoreFlagSchema> => f !== null)),
    z.object({}).passthrough().transform(() => []),
    z.null().transform(() => []),
  ]).optional().default([]),
});
export type Score = z.infer<typeof ScoreSchema>;

const ContinuityIssueSchema = z.union([
  // Object form (correct)
  z.object({
    kind: z.enum(["character_drift", "location_unset", "hook_late", "length_off"]).optional().default("character_drift"),
    episodeIndex: z.number().int().optional().default(1),
    detail: z.string().optional().default(""),
  }),
  // String form (model returns "kind: detail")
  z.string().transform((s) => {
    const kindMap: Record<string, "character_drift" | "location_unset" | "hook_late" | "length_off"> = {
      character_drift: "character_drift",
      location_unset: "location_unset",
      hook_late: "hook_late",
      length_off: "length_off",
    };
    const lower = s.toLowerCase();
    const kind = Object.keys(kindMap).find((k) => lower.includes(k)) ?? "character_drift";
    return { kind: kindMap[kind] ?? "character_drift", episodeIndex: 1, detail: s };
  }),
]);

export const ContinuityReportSchema = z.object({
  consistent: z.union([
    z.boolean(),
    z.null().transform(() => false),
    z.string().transform((s) => s.toLowerCase() !== "false"),
  ]),
  issues: z.array(ContinuityIssueSchema).optional().default([]),
});
export type ContinuityReport = z.infer<typeof ContinuityReportSchema>;

export const MemoryHitSchema = z.object({
  kind: z.enum(["winning_hook", "trope_cliche", "char_archetype"]),
  snippet: z.string(),
  score: z.number(),
});
export type MemoryHit = z.infer<typeof MemoryHitSchema>;

export const BibleSchema = z.object({
  brief: BriefSchema,
  arc: ArcSchema,
  beatSheets: z.array(BeatSheetSchema),
  finalScore: ScoreSchema,
  iterations: z.number().int(),
});
export type Bible = z.infer<typeof BibleSchema>;

// ════════════════════════════════════════════════════════════════
// SCRIPT GENERATION
// ════════════════════════════════════════════════════════════════

export const EmotionTagSchema = z.enum([
  "neutral", "tense", "angry", "heartbroken", "shocked",
  "warm", "cold", "desperate", "smug", "fearful",
]);

export const ScriptLineSchema = z.object({
  speaker: z.string().optional(),
  character: z.string().optional(),     // alias for speaker
  text: z.string().optional().default(""),
  line: z.string().optional(),          // alias for text
  dialogue: z.string().optional(),      // alias for text
  direction: z.string().optional(),
  emotionTag: z.string().optional().default("neutral"),
  durationHint: z.preprocess(
    (v) => (v == null || v === "" || isNaN(Number(v)) ? 3 : Number(v)),
    z.number(),
  ),
}).transform((l) => ({
  speaker: l.speaker ?? l.character ?? "CHARACTER",
  text: l.text || l.line || l.dialogue || "",
  direction: l.direction,
  emotionTag: (EmotionTagSchema.safeParse(l.emotionTag).success
    ? l.emotionTag
    : "neutral") as z.infer<typeof EmotionTagSchema>,
  durationHint: l.durationHint ?? 3,
}));
export type ScriptLine = z.infer<typeof ScriptLineSchema>;

export const BeatScriptSchema = z.object({
  beatKind: BeatKindLenientSchema.optional(),
  kind: z.string().optional(),           // alias: model often uses "kind" not "beatKind"
  beat: z.string().optional(),
  type: z.string().optional(),
  startSec: z.coerce.number().optional().default(0),
  endSec: z.coerce.number().optional().default(15),
  lines: z.array(z.union([
    ScriptLineSchema,
    // LLM returns lines as "SPEAKER: text" strings
    z.string().transform((s) => {
      const colonIdx = s.indexOf(": ");
      const speaker = colonIdx > 0 ? s.slice(0, colonIdx).trim() : "ACTION";
      const text    = colonIdx > 0 ? s.slice(colonIdx + 2).trim() : s;
      return { speaker, text, direction: undefined, emotionTag: "neutral" as const, durationHint: 3 };
    }),
  ])).optional(),
  // flat forms
  character: z.string().optional(),
  characters: z.array(z.string()).optional(),
  line: z.string().optional(),
  dialogue: z.union([
    z.string(),
    z.array(z.string()),                 // model returns dialogue as string[]
    z.array(z.object({                   // model returns dialogue as { speaker, line }[]
      speaker: z.string().optional(),
      line: z.string().optional(),
      text: z.string().optional(),       // alias for line
      emotionTag: z.string().optional(),
      durationHint: z.preprocess(
        (v) => (v == null || v === "" || isNaN(Number(v)) ? undefined : Number(v)),
        z.number().optional(),
      ),
      direction: z.string().optional(),
    })),
  ]).optional(),
  description: z.string().optional(),
  location: z.string().optional(),
  otherCharacter: z.string().optional(),
}).transform((b) => {
  const beatKind = (() => {
    if (b.beatKind && b.beatKind !== "SETUP") return b.beatKind;
    const s = b.kind ?? b.beat ?? b.type ?? "";
    return BeatKindLenientSchema.parse(s || "SETUP");
  })();

  let lines: z.infer<typeof ScriptLineSchema>[] = [];
  const speaker = b.character ?? b.characters?.[0] ?? "CHARACTER";

  if (b.lines && b.lines.length > 0) {
    lines = b.lines;
  } else if (Array.isArray(b.dialogue) && b.dialogue.length > 0) {
    if (typeof b.dialogue[0] === "string") {
      // dialogue: string[] → one line per string
      lines = (b.dialogue as string[]).map((d, i) => ({
        speaker: i === 0 ? speaker : (b.characters?.[i] ?? speaker),
        text: d,
        direction: undefined,
        emotionTag: "neutral" as const,
        durationHint: 3,
      }));
    } else {
      // dialogue: { speaker?, line?, text? }[] → convert to ScriptLine
      const objs = b.dialogue as Array<{ speaker?: string; line?: string; text?: string; emotionTag?: string; durationHint?: number; direction?: string }>;
      lines = objs.map((d) => ({
        speaker: d.speaker ?? speaker,
        text: d.line ?? d.text ?? "",
        direction: d.direction,
        emotionTag: "neutral" as const,
        durationHint: d.durationHint ?? 3,
      }));
    }
  } else if (b.line || (typeof b.dialogue === "string" && b.dialogue)) {
    lines = [{
      speaker,
      text: b.line ?? (b.dialogue as string),
      direction: undefined,
      emotionTag: "neutral" as const,
      durationHint: 3,
    }];
  } else {
    const text = b.description ?? "Scene continues.";
    lines = [{ speaker: "ACTION", text, direction: undefined, emotionTag: "neutral" as const, durationHint: 3 }];
  }

  return { beatKind, startSec: b.startSec ?? 0, endSec: b.endSec ?? 15, lines };
});
export type BeatScript = z.infer<typeof BeatScriptSchema>;

export const EpisodeScriptSchema = z.object({
  episodeIndex: z.coerce.number().int().optional().default(1),
  episodeTitle: z.string().optional().default(""),
  totalDurationSec: z.coerce.number().optional().default(90),
  beatScripts: z.array(BeatScriptSchema).optional().default([]),
});
export type EpisodeScript = z.infer<typeof EpisodeScriptSchema>;

export const ScriptFlagSchema = z.object({
  severity: z.enum(["info", "warn", "block"]),
  episodeIndex: z.number().int(),
  beatKind: BeatKindSchema.optional(),
  lineIndex: z.number().int().optional(),
  reason: z.string(),
});

export const EpisodeScriptScoreSchema = z.object({
  episodeIndex:  z.coerce.number().int().optional().default(1),
  episodeTitle:  z.string().optional(),
  // Flat fields (expected)
  naturalness:   z.coerce.number().optional(),
  emotionPunch:  z.coerce.number().optional(),
  hookLine:      z.coerce.number().optional(),
  cliffLine:     z.coerce.number().optional(),
  overall:       z.coerce.number().optional(),
  overallScore:  z.coerce.number().optional(), // alias LLM sometimes uses
  // Nested object (LLM sometimes nests scores here)
  axisScores: z.object({
    naturalness:  z.coerce.number().optional(),
    emotionPunch: z.coerce.number().optional(),
    hookLine:     z.coerce.number().optional(),
    cliffLine:    z.coerce.number().optional(),
  }).optional(),
  // Cap flags array — LLM sometimes dumps dozens; workflow only needs warn/block
  flags: z.array(z.union([ScriptFlagSchema, z.any()])).optional().default([]),
}).transform((v) => {
  const rawFlags = (v.flags ?? []) as Array<{ severity?: string; episodeIndex?: number; beatKind?: string; lineIndex?: number; reason?: string }>;
  const parsedFlags = rawFlags
    .map((f) => ScriptFlagSchema.safeParse(f))
    .filter((r) => r.success)
    .map((r) => (r as { success: true; data: z.infer<typeof ScriptFlagSchema> }).data)
    .filter((f) => f.severity !== "info")  // keep only warn/block — info adds noise
    .slice(0, 5);                           // cap at 5 — enough signal for patcher
  return {
    episodeIndex: v.episodeIndex,
    episodeTitle: v.episodeTitle,
    naturalness:  v.naturalness  ?? v.axisScores?.naturalness  ?? 70,
    emotionPunch: v.emotionPunch ?? v.axisScores?.emotionPunch ?? 70,
    hookLine:     v.hookLine     ?? v.axisScores?.hookLine     ?? 70,
    cliffLine:    v.cliffLine    ?? v.axisScores?.cliffLine    ?? 70,
    overall:      v.overall      ?? v.overallScore             ?? 70,
    flags:        parsedFlags,
  };
});
export type EpisodeScriptScore = z.infer<typeof EpisodeScriptScoreSchema>;

export const ScriptBatchScoreSchema = z.object({
  scores: z.array(z.union([
    EpisodeScriptScoreSchema,
    z.string().transform(() => null),   // LLM adds explanatory strings — discard
    z.null(),
  ])).transform((arr) => arr.filter((s): s is z.infer<typeof EpisodeScriptScoreSchema> => s !== null)),
  avgOverall: z.coerce.number().min(0).max(100).optional().default(70),
  weakEpisodes: z.array(
    z.union([
      z.number().int(),
      z.object({ episodeIndex: z.coerce.number().int() }).transform((o) => o.episodeIndex),
    ])
  ).optional().default([]),
});
export type ScriptBatchScore = z.infer<typeof ScriptBatchScoreSchema>;

export const VoiceConsistencyReportSchema = z.object({
  consistent: z.boolean().optional().default(true),
  issues: z.array(z.object({
    characterName:    z.string().optional(),
    character:        z.string().optional(), // alias
    episodeIndex:     z.coerce.number().int().optional().default(1),
    beatKind:         BeatKindSchema.optional(),
    detail:           z.string().optional(),
    issueDescription: z.string().optional(), // alias
    lineText:         z.string().optional(), // extra field LLM adds
  }).transform((v) => ({
    characterName: v.characterName ?? v.character ?? "unknown",
    episodeIndex:  v.episodeIndex,
    beatKind:      v.beatKind,
    detail:        v.detail ?? v.issueDescription ?? "",
    lineText:      v.lineText,
  }))).optional().default([]),
});
export type VoiceConsistencyReport = z.infer<typeof VoiceConsistencyReportSchema>;

const VoiceAttrSchema = z.object({
  vocabularyRange:   z.string().optional(),
  vocabulary_range:  z.string().optional(),
  vocabRange:        z.string().optional(), // short alias model uses
  vocab:             z.string().optional(), // minimal alias
  sentenceLength:    z.string().optional(),
  sentence_length:   z.string().optional(),
  emotionalDefaults: z.string().optional(),
  emotional_defaults:z.string().optional(),
  speechTics:        z.string().optional(),
  speech_tics:       z.string().optional(),
  exampleLines:      z.array(z.string()).optional(),
  example_lines:     z.array(z.string()).optional(),
  examples:          z.array(z.string()).optional(), // alias model uses
  notes:             z.string().optional(),
}).optional();

export const CharVoiceProfileSchema = z.object({
  // correct fields
  character:   CharacterSchema.optional(),
  voiceNotes:  z.string().optional(),
  exampleLines: z.array(z.string()).optional().default([]),
  examples:     z.array(z.string()).optional(), // flat alias
  // model often returns flat name + voice object
  name: z.string().optional(),
  voice:             z.union([VoiceAttrSchema, z.string()]).optional(),
  voice_attributes:  z.union([VoiceAttrSchema, z.string()]).optional(),
  voiceAttributes:   z.union([VoiceAttrSchema, z.string()]).optional(),
  // flat aliases model returns directly on root
  vocabRange:        z.string().optional(),
  vocab:             z.string().optional(),
  vocabularyRange:   z.string().optional(),
  sentenceLength:    z.string().optional(),
  emotionalDefaults: z.string().optional(),
  emotional:         z.string().optional(),
  speechTics:        z.string().optional(),
  tics:              z.string().optional(),
  // other aliases
  description: z.string().optional(),
  traits: z.string().optional(),
}).transform((p) => {
  const rawVoice = p.voice ?? p.voice_attributes ?? p.voiceAttributes;
  const voiceObj = typeof rawVoice === "object" ? rawVoice : undefined;
  const voiceStr = typeof rawVoice === "string"  ? rawVoice : undefined;
  const voiceNotes = p.voiceNotes
    ?? voiceStr
    ?? p.description
    ?? p.traits
    // flat fields model dumps directly on root object
    ?? [
        p.vocabRange ?? p.vocab ?? p.vocabularyRange ?? voiceObj?.vocabularyRange ?? voiceObj?.vocabulary_range ?? voiceObj?.vocabRange ?? voiceObj?.vocab,
        p.sentenceLength ?? voiceObj?.sentenceLength  ?? voiceObj?.sentence_length,
        p.emotionalDefaults ?? p.emotional ?? voiceObj?.emotionalDefaults ?? voiceObj?.emotional_defaults,
        p.speechTics ?? p.tics ?? voiceObj?.speechTics ?? voiceObj?.speech_tics,
      ].filter(Boolean).join(". ")
    ?? "";
  const exampleLines = p.exampleLines?.length
    ? p.exampleLines
    : p.examples?.length
    ? p.examples
    : (voiceObj?.exampleLines ?? voiceObj?.example_lines ?? voiceObj?.examples ?? []);
  const character = p.character ?? {
    name: p.name ?? "Character",
    role: "character",
    traits: [],
  };
  return { character, voiceNotes, exampleLines };
});
export type CharVoiceProfile = z.infer<typeof CharVoiceProfileSchema>;

export const DialogueMemoryHitSchema = z.object({
  kind: z.enum(["winning_hook_line", "winning_cliff_line", "emotion_pattern"]),
  snippet: z.string(),
  score: z.number(),
});
export type DialogueMemoryHit = z.infer<typeof DialogueMemoryHitSchema>;

export const ScriptPackageSchema = z.object({
  bible: BibleSchema,
  charVoiceProfiles: z.array(CharVoiceProfileSchema),
  scripts: z.array(EpisodeScriptSchema),
  batchScore: ScriptBatchScoreSchema,
  iterations: z.number().int(),
});
export type ScriptPackage = z.infer<typeof ScriptPackageSchema>;

// ════════════════════════════════════════════════════════════════
// CRITIC / OPTIMIZER
// ════════════════════════════════════════════════════════════════

export const CriticInputSchema = z.object({
  bible: BibleSchema,
  scriptPackage: ScriptPackageSchema,
});
export type CriticInput = z.infer<typeof CriticInputSchema>;

// Map verbose LLM dimension names → canonical enum values
const DIMENSION_MAP: Record<string, string> = {
  hookdialoguesync: "hook", hookline: "hook", hook_dialogue_sync: "hook",
  narrativealignment: "narrative", narrative_alignment: "narrative",
  pacingscore: "pacing", pacing_score: "pacing",
  emotionalarc: "emotion", emotional_arc: "emotion",
  cliffline: "cliff", cliff_line: "cliff",
  dialoguequality: "dialogue",
};

export const CritiqueFlagSchema = z.object({
  severity:     z.enum(["info", "warn", "block"]).optional().default("warn"),
  episodeIndex: z.coerce.number().int().optional().default(1),
  beatKind:     BeatKindSchema.optional(),
  dimension:    z.string().optional().default("narrative"),
  reason:       z.string().optional(),
  suggestedFix: z.string().optional(),
  message:      z.string().optional(), // alias
}).transform((v) => {
  const raw = (v.dimension ?? "narrative").toLowerCase().replace(/[_\s]/g, "");
  const canonical = DIMENSION_MAP[raw] ?? (
    ["narrative","dialogue","pacing","emotion","hook","cliff"].includes(raw) ? raw : "narrative"
  );
  return {
    severity: v.severity,
    episodeIndex: v.episodeIndex,
    beatKind: v.beatKind,
    dimension: canonical as "narrative"|"dialogue"|"pacing"|"emotion"|"hook"|"cliff",
    reason: v.reason ?? v.suggestedFix ?? v.message ?? "",
    suggestedFix: v.suggestedFix,
  };
});

export const EpisodeCritiqueSchema = z.object({
  episodeIndex:       z.coerce.number().int().optional().default(1),
  narrativeAlignment: z.coerce.number().optional().default(70),
  pacingScore:        z.coerce.number().optional().default(70),
  emotionalArc:       z.coerce.number().optional().default(70),
  hookDialogueSync:   z.coerce.number().optional().default(70),
  overall:            z.coerce.number().optional().default(70),
  flags:  z.array(CritiqueFlagSchema).optional().default([]),
  issues: z.array(z.any()).optional().default([]), // alias LLM sometimes uses instead of flags
});
export type EpisodeCritique = z.infer<typeof EpisodeCritiqueSchema>;

const safeNum = (defaultVal: number) =>
  z.preprocess(
    (v) => (v == null || v === "" || isNaN(Number(v)) ? defaultVal : Math.min(100, Math.max(0, Number(v)))),
    z.number(),
  );

export const SeriesCritiqueSchema = z.object({
  episodeCritiques: z.array(EpisodeCritiqueSchema),
  seriesCoherence:  safeNum(70).optional().default(70),
  originalityScore: safeNum(70).optional().default(70),
  midpointSag: z.boolean().nullish().transform((v) => v ?? false),
  twistSetup: z.union([z.number(), z.boolean()])
    .transform((v) => typeof v === "boolean" ? (v ? 80 : 40) : v)
    .optional().default(70),
  overallSeries: safeNum(70).optional().default(70),
});
export type SeriesCritique = z.infer<typeof SeriesCritiqueSchema>;

export const EpisodeRetentionSchema = z.object({
  episodeIndex:         z.coerce.number().int().optional(),
  episodeNumber:        z.coerce.number().int().optional(), // alias LLM sometimes uses
  predictedRetentionPct: z.coerce.number().optional(),
  retentionRate:        z.coerce.number().optional(),      // alias LLM sometimes uses (0-1 scale)
  dropRisk: z.enum(["low", "medium", "high"]).optional().default("low"),
  dropReason: z.string().optional(),
}).transform((v) => ({
  episodeIndex: v.episodeIndex ?? v.episodeNumber ?? 1,
  // retentionRate is 0-1 scale, predictedRetentionPct is 0-100
  predictedRetentionPct: v.predictedRetentionPct != null
    ? v.predictedRetentionPct > 1 ? v.predictedRetentionPct : v.predictedRetentionPct * 100
    : v.retentionRate != null
    ? v.retentionRate > 1 ? v.retentionRate : v.retentionRate * 100
    : 50,
  dropRisk: v.dropRisk,
  dropReason: v.dropReason,
}));

const toPercent = (v: number) => (v > 0 && v <= 1 ? v * 100 : v);

export const RetentionCurveSchema = z.object({
  byEpisode: z.array(EpisodeRetentionSchema).optional().default([]),
  ep10Pred: z.coerce.number().optional().default(50),
  ep30Pred: z.coerce.number().optional().default(40),
  epFinalPred: z.coerce.number().optional().default(30),
  highDropEpisodes: z.array(z.number().int()).optional().default([]),
}).transform((v) => ({
  byEpisode: v.byEpisode,
  ep10Pred: toPercent(v.ep10Pred),
  ep30Pred: toPercent(v.ep30Pred),
  epFinalPred: toPercent(v.epFinalPred),
  highDropEpisodes: v.highDropEpisodes,
}));
export type RetentionCurve = z.infer<typeof RetentionCurveSchema>;

export const QualityScoreSchema = z.object({
  narrative:        z.coerce.number().optional().default(70),
  narrativeScore:   z.coerce.number().optional(),  // alias
  dialogue:         z.coerce.number().optional().default(70),
  dialogueScore:    z.coerce.number().optional(),  // alias
  retention:        z.coerce.number().optional().default(70),
  retentionScore:   z.coerce.number().optional(),  // alias
  originality:      z.coerce.number().optional().default(70),
  originalityScore: z.coerce.number().optional(),  // alias
  overall:          z.coerce.number().optional().default(70),
  overallScore:     z.coerce.number().optional(),  // alias
}).transform((v) => ({
  narrative:   v.narrative   ?? v.narrativeScore   ?? 70,
  dialogue:    v.dialogue    ?? v.dialogueScore    ?? 70,
  retention:   v.retention   ?? v.retentionScore   ?? 70,
  originality: v.originality ?? v.originalityScore ?? 70,
  overall:     v.overall     ?? v.overallScore     ?? 70,
}));
export type QualityScore = z.infer<typeof QualityScoreSchema>;

export const ArcPatchSchema = z.object({
  episodeIndex:  z.coerce.number().int().optional().default(1),
  field:         z.string().optional(),
  patchType:     z.string().optional(),         // alias
  originalValue: z.string().optional(),
  patchedValue:  z.string().optional(),
  reason:        z.string().optional(),
  suggestedFix:  z.string().optional(),         // alias
  severity:      z.string().optional(),
  changes:       z.record(z.string()).optional(), // LLM nests changes here
}).transform((v) => ({
  episodeIndex:  v.episodeIndex,
  field:         v.field ?? v.patchType ?? "narrative",
  originalValue: v.originalValue ?? Object.values(v.changes ?? {})[0] ?? "",
  patchedValue:  v.patchedValue ?? Object.values(v.changes ?? {})[0] ?? "",
  reason:        v.reason ?? v.suggestedFix ?? "",
}));

export const DialoguePatchSchema = z.object({
  episodeIndex:      z.coerce.number().int().optional().default(1),
  beatKind:          BeatKindSchema.optional(),
  beatIndex:         z.coerce.number().int().optional(),  // alias LLM uses
  lineIndex:         z.coerce.number().int().optional().default(0),
  originalText:      z.string().optional().default(""),
  originalLine:      z.string().optional(),   // alias LLM uses
  patchedText:       z.string().optional().default(""),
  patchedLine:       z.string().optional(),   // alias LLM uses
  patchedEmotionTag: z.string().optional(),
  reason:            z.string().optional(),
  patchReason:       z.string().optional(),   // alias
}).transform((v) => ({
  episodeIndex:      v.episodeIndex,
  beatKind:          v.beatKind ?? "HOOK" as const,
  lineIndex:         v.lineIndex,
  originalText:      v.originalText ?? v.originalLine ?? "",
  patchedText:       v.patchedText ?? v.patchedLine ?? "",
  patchedEmotionTag: v.patchedEmotionTag,
  reason:            v.reason ?? v.patchReason ?? "",
}));

export const OptimizationResultSchema = z.object({
  arcPatches: z.array(ArcPatchSchema),
  dialoguePatches: z.array(DialoguePatchSchema),
  patchedScripts: z.array(EpisodeScriptSchema),
  summary: z.string(),
});
export type OptimizationResult = z.infer<typeof OptimizationResultSchema>;

export const DatasetSignalSchema = z.object({
  kind: z.enum([
    "winning_hook", "winning_cliff", "winning_arc_pattern",
    "strong_emotion_beat", "weak_pattern", "drop_risk_pattern",
  ]),
  snippet: z.string(),
  episodeIndex: z.number().int().optional(),
  beatKind: BeatKindSchema.optional(),
  qualityScore: z.number().min(0).max(100),
  shouldIndex: z.boolean(),
});
export type DatasetSignal = z.infer<typeof DatasetSignalSchema>;

export const PostOptimizationSchema = z.object({
  bible: BibleSchema,
  scriptPackage: ScriptPackageSchema,
  seriesCritique: SeriesCritiqueSchema,
  retentionCurve: RetentionCurveSchema,
  qualityScore: QualityScoreSchema,
  optimizationResult: OptimizationResultSchema.nullable(),
  wasOptimized: z.boolean(),
});
export type PostOptimization = z.infer<typeof PostOptimizationSchema>;

export const CriticReportSchema = z.object({
  bible: BibleSchema,
  scriptPackage: ScriptPackageSchema,
  seriesCritique: SeriesCritiqueSchema,
  retentionCurve: RetentionCurveSchema,
  qualityScore: QualityScoreSchema,
  optimizationResult: OptimizationResultSchema.nullable(),
  datasetSignals: z.array(DatasetSignalSchema),
  iterations: z.number().int(),
  readyForMedia: z.boolean(),
});
export type CriticReport = z.infer<typeof CriticReportSchema>;

// ════════════════════════════════════════════════════════════════
// MEDIA AGENTS
// ════════════════════════════════════════════════════════════════

export const SceneDescriptionSchema = z.object({
  beatKind: BeatKindLenientSchema.optional().default("SETUP"),
  kind: z.string().optional(),     // alias — model sometimes uses "kind" not "beatKind"
  description: z.string().optional().default(""),
  cameraAngle: z.string()          // accept any string — model returns compound values
    .transform((s) => {
      const lower = s.toLowerCase();
      if (lower.includes("close")) return "close-up";
      if (lower.includes("wide")) return "wide";
      if (lower.includes("pov")) return "POV";
      if (lower.includes("overhead") || lower.includes("top")) return "overhead";
      if (lower.includes("dutch")) return "dutch-angle";
      return "medium";
    })
    .pipe(z.enum(["close-up", "medium", "wide", "POV", "overhead", "dutch-angle"]))
    .optional().default("medium"),
  mood: z.string().optional().default("neutral"),
  imagePrompt: z.string(),
}).transform((s) => ({
  beatKind: s.beatKind ?? (s.kind ? BeatKindLenientSchema.parse(s.kind) : "SETUP" as const),
  description: s.description,
  cameraAngle: s.cameraAngle ?? "medium" as const,
  mood: s.mood ?? "neutral",
  imagePrompt: s.imagePrompt,
}));

export const EpisodeSceneDesignSchema = z.object({
  episodeIndex: z.number().int(),
  visualStyle: z.string(),
  colorPalette: z.array(z.string()).max(5),
  scenes: z.array(SceneDescriptionSchema),
});
export type EpisodeSceneDesign = z.infer<typeof EpisodeSceneDesignSchema>;

export const GeneratedFrameSchema = z.object({
  beatKind: BeatKindSchema,
  imageUrl: z.string().url(),
  seed: z.number().int(),
  model: z.string(),
  widthPx: z.number().int(),
  heightPx: z.number().int(),
});

export const EpisodeImagesSchema = z.object({
  episodeIndex: z.number().int(),
  frames: z.array(GeneratedFrameSchema),
});
export type EpisodeImages = z.infer<typeof EpisodeImagesSchema>;

export const LineTimingSchema = z.object({
  lineIndex:   z.coerce.number().int(),
  speaker:     z.string().optional().default("CHARACTER"),
  startMs:     z.coerce.number().int().optional(),
  startTimeMs: z.coerce.number().int().optional(), // LLM alias
  endMs:       z.coerce.number().int().optional(),
  endTimeMs:   z.coerce.number().int().optional(),  // LLM alias
}).transform((v) => ({
  lineIndex: v.lineIndex,
  speaker:   v.speaker ?? "CHARACTER",
  startMs:   v.startMs ?? v.startTimeMs ?? 0,
  endMs:     v.endMs   ?? v.endTimeMs   ?? 0,
}));

export const EpisodeVoiceSchema = z.object({
  episodeIndex: z.coerce.number().int(),
  audioUrl: z.string().url(),
  durationMs: z.coerce.number().int(),
  lineTimings: z.array(LineTimingSchema),
  voiceModel: z.string().optional().default("stub"),
});
export type EpisodeVoice = z.infer<typeof EpisodeVoiceSchema>;

export const SubtitleLineSchema = z.object({
  idx:   z.coerce.number().int(),
  start: z.string(),  // "HH:MM:SS,mmm"
  end:   z.string(),  // "HH:MM:SS,mmm"
  text:  z.string(),  // may include "Speaker: dialogue"
});
export type SubtitleLine = z.infer<typeof SubtitleLineSchema>;

// LLM output schema — structured lines only, avoids multi-line strings in JSON.
export const EpisodeSubtitleOutputSchema = z.object({
  episodeIndex: z.coerce.number().int(),
  lines:        z.array(SubtitleLineSchema).default([]),
});
export type EpisodeSubtitleOutput = z.infer<typeof EpisodeSubtitleOutputSchema>;

// Runtime schema — srtContent/vttContent built from lines in the workflow step.
export const EpisodeSubtitleSchema = z.object({
  episodeIndex: z.coerce.number().int(),
  srtContent:   z.string().optional().default(""),
  vttContent:   z.string().optional().default(""),
  subtitleUrl:  z.string().optional().default("").transform((v) =>
    v && v.startsWith("http") ? v : "https://placeholder.r2.dev/subtitle-stub.srt"
  ),
});
export type EpisodeSubtitle = z.infer<typeof EpisodeSubtitleSchema>;

export const EpisodeVideoAssetSchema = z.object({
  episodeIndex: z.number().int(),
  episodeTitle: z.string(),
  videoUrl: z.string().url(),
  thumbnailUrl: z.string().url(),
  durationSec: z.number(),
  format: z.string(),
  resolution: z.string(),
  sizeBytes: z.number().int(),
});
export type EpisodeVideoAsset = z.infer<typeof EpisodeVideoAssetSchema>;

export const MediaSynthesisSchema = z.object({
  criticReport: CriticReportSchema,
  sceneDesigns: z.array(EpisodeSceneDesignSchema),
  episodeImages: z.array(EpisodeImagesSchema),
  episodeVoices: z.array(EpisodeVoiceSchema),
});
export type MediaSynthesis = z.infer<typeof MediaSynthesisSchema>;

export const ManifestEpisodeSchema = z.object({
  index: z.number().int(),
  title: z.string(),
  videoUrl: z.string().url(),
  thumbnailUrl: z.string().url(),
  subtitleUrl: z.string().url(),
  durationSec: z.number(),
  format: z.string(),
  resolution: z.string(),
});

export const MediaManifestSchema = z.object({
  seriesTitle: z.string(),
  seriesId: z.string(),
  totalEpisodes: z.number().int(),
  totalDurationSec: z.number(),
  format: z.string(),
  language: z.string(),
  episodes: z.array(ManifestEpisodeSchema),
  manifestUrl: z.string().url(),
  createdAt: z.string().datetime(),
});
export type MediaManifest = z.infer<typeof MediaManifestSchema>;

export const MediaPackageSchema = z.object({
  criticReport: CriticReportSchema,
  sceneDesigns: z.array(EpisodeSceneDesignSchema),
  episodeAssets: z.array(EpisodeVideoAssetSchema),
  episodeImages: z.array(EpisodeImagesSchema).optional().default([]),
  manifest: MediaManifestSchema,
});
export type MediaPackage = z.infer<typeof MediaPackageSchema>;

export const ImageGenOutputSchema = z.object({
  criticReport: CriticReportSchema,
  sceneDesigns: z.array(EpisodeSceneDesignSchema),
  episodeImages: z.array(EpisodeImagesSchema),
});

export const VoiceSynthOutputSchema = z.object({
  criticReport: CriticReportSchema,
  sceneDesigns: z.array(EpisodeSceneDesignSchema),
  episodeVoices: z.array(EpisodeVoiceSchema),
});
