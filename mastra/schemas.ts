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
  age: z.coerce.number().int().optional(),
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
  z.object({
    ep10: z.number().optional(), ep30: z.number().optional(), ep60: z.number().optional(),
    overall: z.number().optional(), average: z.number().optional(),
  }).transform((o) => {
    const vals = [o.ep10, o.ep30, o.ep60, o.overall, o.average].filter((v): v is number => v != null);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 70;
  }),
]);

const ScoreFlagSchema = z.object({
  severity: z.enum(["info", "warn", "block"]).optional(),
  type: z.string().optional(),
  episodeIndex: z.coerce.number().int().optional(),
  beatIndex: z.coerce.number().int().optional(),
  reason: z.string().optional(),
  detail: z.string().optional(),
  message: z.string().optional(),
}).transform((f) => ({
  severity: (f.severity ?? (f.type === "warn" ? "warn" : f.type === "block" ? "block" : "info")) as "info" | "warn" | "block",
  episodeIndex: f.episodeIndex,
  beatIndex: f.beatIndex,
  reason: f.reason ?? f.detail ?? f.message ?? "",
}));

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
  speaker: z.string().optional().default("CHARACTER"),
  text: z.string().optional().default(""),
  line: z.string().optional(),          // alias for text
  dialogue: z.string().optional(),      // alias for text
  direction: z.string().optional(),
  emotionTag: z.string().optional().default("neutral"),
  durationHint: z.coerce.number().optional().default(3),
}).transform((l) => ({
  speaker: l.speaker ?? "CHARACTER",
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
  lines: z.array(ScriptLineSchema).optional(),
  // flat forms
  character: z.string().optional(),
  characters: z.array(z.string()).optional(),
  line: z.string().optional(),
  dialogue: z.union([
    z.string(),
    z.array(z.string()),                 // model often returns dialogue as string[]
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
  } else if (Array.isArray(b.dialogue)) {
    // dialogue: string[] → one line object per string
    lines = b.dialogue.map((d, i) => ({
      speaker: i === 0 ? speaker : (b.characters?.[i] ?? speaker),
      text: d,
      direction: undefined,
      emotionTag: "neutral" as const,
      durationHint: 3,
    }));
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
  episodeIndex: z.number().int(),
  naturalness: z.number().min(0).max(100),
  emotionPunch: z.number().min(0).max(100),
  hookLine: z.number().min(0).max(100),
  cliffLine: z.number().min(0).max(100),
  overall: z.number().min(0).max(100),
  flags: z.array(ScriptFlagSchema).optional().default([]),
  lineIssues: z.array(z.any()).optional().default([]),
});
export type EpisodeScriptScore = z.infer<typeof EpisodeScriptScoreSchema>;

export const ScriptBatchScoreSchema = z.object({
  scores: z.array(EpisodeScriptScoreSchema),
  avgOverall: z.number().min(0).max(100),
  weakEpisodes: z.array(z.number().int()),
});
export type ScriptBatchScore = z.infer<typeof ScriptBatchScoreSchema>;

export const VoiceConsistencyReportSchema = z.object({
  consistent: z.boolean(),
  issues: z.array(z.object({
    characterName: z.string(),
    episodeIndex: z.number().int(),
    beatKind: BeatKindSchema.optional(),
    detail: z.string(),
  })),
});
export type VoiceConsistencyReport = z.infer<typeof VoiceConsistencyReportSchema>;

export const CharVoiceProfileSchema = z.object({
  // correct fields
  character: CharacterSchema.optional(),
  voiceNotes: z.string().optional(),
  exampleLines: z.array(z.string()).optional().default([]),
  // model often returns flat name + voice object
  name: z.string().optional(),
  voice: z.object({
    vocabularyRange: z.string().optional(),
    sentenceLength: z.string().optional(),
    emotionalDefaults: z.string().optional(),
    speechTics: z.string().optional(),
    exampleLines: z.array(z.string()).optional(),
    notes: z.string().optional(),
  }).optional(),
  // other aliases
  description: z.string().optional(),
  traits: z.string().optional(),
}).transform((p) => {
  const voiceObj = p.voice;
  const voiceNotes = p.voiceNotes
    ?? p.description
    ?? p.traits
    ?? [
        voiceObj?.vocabularyRange,
        voiceObj?.sentenceLength,
        voiceObj?.emotionalDefaults,
        voiceObj?.speechTics,
      ].filter(Boolean).join(". ")
    ?? "";
  const exampleLines = p.exampleLines?.length
    ? p.exampleLines
    : (voiceObj?.exampleLines ?? []);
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

export const CritiqueFlagSchema = z.object({
  severity: z.enum(["info", "warn", "block"]),
  episodeIndex: z.number().int(),
  beatKind: BeatKindSchema.optional(),
  dimension: z.enum(["narrative", "dialogue", "pacing", "emotion", "hook", "cliff"]),
  reason: z.string(),
  suggestedFix: z.string().optional(),
});

export const EpisodeCritiqueSchema = z.object({
  episodeIndex: z.number().int(),
  narrativeAlignment: z.number().min(0).max(100),
  pacingScore: z.number().min(0).max(100),
  emotionalArc: z.number().min(0).max(100),
  hookDialogueSync: z.number().min(0).max(100),
  overall: z.number().min(0).max(100),
  flags: z.array(CritiqueFlagSchema),
});
export type EpisodeCritique = z.infer<typeof EpisodeCritiqueSchema>;

export const SeriesCritiqueSchema = z.object({
  episodeCritiques: z.array(EpisodeCritiqueSchema),
  seriesCoherence: z.number().min(0).max(100),
  originalityScore: z.number().min(0).max(100),
  midpointSag: z.boolean(),
  twistSetup: z.number().min(0).max(100),
  overallSeries: z.number().min(0).max(100),
});
export type SeriesCritique = z.infer<typeof SeriesCritiqueSchema>;

export const EpisodeRetentionSchema = z.object({
  episodeIndex: z.number().int(),
  predictedRetentionPct: z.number().min(0).max(100),
  dropRisk: z.enum(["low", "medium", "high"]),
  dropReason: z.string().optional(),
});

export const RetentionCurveSchema = z.object({
  byEpisode: z.array(EpisodeRetentionSchema),
  ep10Pred: z.number().min(0).max(100),
  ep30Pred: z.number().min(0).max(100),
  epFinalPred: z.number().min(0).max(100),
  highDropEpisodes: z.array(z.number().int()),
});
export type RetentionCurve = z.infer<typeof RetentionCurveSchema>;

export const QualityScoreSchema = z.object({
  narrative: z.number().min(0).max(100),
  dialogue: z.number().min(0).max(100),
  retention: z.number().min(0).max(100),
  originality: z.number().min(0).max(100),
  overall: z.number().min(0).max(100),
});
export type QualityScore = z.infer<typeof QualityScoreSchema>;

export const ArcPatchSchema = z.object({
  episodeIndex: z.number().int(),
  field: z.string(),
  originalValue: z.string(),
  patchedValue: z.string(),
  reason: z.string(),
});

export const DialoguePatchSchema = z.object({
  episodeIndex: z.number().int(),
  beatKind: BeatKindSchema,
  lineIndex: z.number().int(),
  originalText: z.string(),
  patchedText: z.string(),
  patchedEmotionTag: z.string().optional(),
  reason: z.string(),
});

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
  beatKind: BeatKindSchema,
  description: z.string(),
  cameraAngle: z.enum(["close-up", "medium", "wide", "POV", "overhead", "dutch-angle"]),
  mood: z.string(),
  imagePrompt: z.string(),
});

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
  lineIndex: z.number().int(),
  speaker: z.string(),
  startMs: z.number().int(),
  endMs: z.number().int(),
});

export const EpisodeVoiceSchema = z.object({
  episodeIndex: z.number().int(),
  audioUrl: z.string().url(),
  durationMs: z.number().int(),
  lineTimings: z.array(LineTimingSchema),
  voiceModel: z.string(),
});
export type EpisodeVoice = z.infer<typeof EpisodeVoiceSchema>;

export const EpisodeSubtitleSchema = z.object({
  episodeIndex: z.number().int(),
  srtContent: z.string(),
  vttContent: z.string(),
  subtitleUrl: z.string().url(),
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
