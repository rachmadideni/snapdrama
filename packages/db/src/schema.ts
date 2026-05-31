import {
  pgTable, uuid, timestamp, text, jsonb,
  integer, numeric, boolean, index,
} from "drizzle-orm/pg-core";

// ── Core ─────────────────────────────────────────────────────────────────────

export const projects = pgTable("projects", {
  id:        uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  status:    text("status").notNull().default("draft"),
  jobId:     text("job_id"),
  // Arc metadata — extracted from bible.arc after story stage for fast queries
  title:     text("title"),
  theme:     text("theme"),
  hook:      text("hook"),
  twist:     text("twist"),
  brief:     jsonb("brief").notNull(),
  prompts:   jsonb("prompts"),
  // Legacy JSONB blobs — kept for backward compat, normalized tables are source of truth
  arc:              jsonb("arc"),
  characterSheets:  jsonb("character_sheets"),
  beatSheets:       jsonb("beat_sheets"),
  voiceProfiles:    jsonb("voice_profiles"),
  scripts:          jsonb("scripts"),
  imageAssets:      jsonb("image_assets"),
  characterRefs:    jsonb("character_refs"),
  videoAssets:      jsonb("video_assets"),
  audioAssets:      jsonb("audio_assets"),
});

export type Project    = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;

// ── Character Reference Packs ─────────────────────────────────────────────────

export const characterRefPacks = pgTable("character_ref_packs", {
  id:          uuid("id").primaryKey().defaultRandom(),
  projectId:   uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  characterId: text("character_id").notNull(),
  version:     integer("version").notNull().default(1),

  // User-supplied reference photo (optional — if present, portrait uses SeedEdit i2i instead of t2i)
  referenceImageUrl:   text("reference_image_url"),
  referenceImageHash:  text("reference_image_hash"),

  // Visual locks
  portraitUrl:         text("portrait_url"),
  portraitHash:        text("portrait_hash"),
  referenceGridUrl:    text("reference_grid_url"),
  referenceGridHash:   text("reference_grid_hash"),
  referenceFrameUrls:  jsonb("reference_frame_urls"), // { front_full, front_upper, face_close, quarter_left, profile_left, quarter_right, profile_right, back_full, back_upper }

  // Prompt locks
  appearancePrompt:   text("appearance_prompt").notNull().default(""),
  voiceProfile:       jsonb("voice_profile"),
  personalityTags:    jsonb("personality_tags"),

  approved:  boolean("approved").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [
  index("idx_char_ref_project").on(t.projectId),
]);

export type CharacterRefPack    = typeof characterRefPacks.$inferSelect;
export type NewCharacterRefPack = typeof characterRefPacks.$inferInsert;

// ── Location Reference Packs ──────────────────────────────────────────────────

export const locationRefPacks = pgTable("location_ref_packs", {
  id:         uuid("id").primaryKey().defaultRandom(),
  projectId:  uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  locationId: text("location_id").notNull(),
  version:    integer("version").notNull().default(1),

  referenceUrl:      text("reference_url"),
  referenceHash:     text("reference_hash"),
  appearancePrompt:  text("appearance_prompt").notNull().default(""),
  lightingProfile:   text("lighting_profile"),
  colorGrade:        text("color_grade"),
  contextImages:     jsonb("context_images"),

  approved:  boolean("approved").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [
  index("idx_loc_ref_project").on(t.projectId),
]);

export type LocationRefPack    = typeof locationRefPacks.$inferSelect;
export type NewLocationRefPack = typeof locationRefPacks.$inferInsert;

// ── Clips ─────────────────────────────────────────────────────────────────────

export const clips = pgTable("clips", {
  id:          uuid("id").primaryKey().defaultRandom(),
  projectId:   uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  episodeNum:  integer("episode_num").notNull(),
  clipIndex:   integer("clip_index").notNull(), // 0-based order within episode
  beatLabel:   text("beat_label"), // e.g. "HOOK", "SETUP-A", "PEAK"

  startSec:    numeric("start_sec").notNull(),
  endSec:      numeric("end_sec").notNull(),
  durationSec: numeric("duration_sec").notNull(),

  shotType:       text("shot_type"),     // close-up | medium | wide
  cameraMovement: text("camera_movement"),
  transitionType: text("transition_type"),
  costumeLock:    text("costume_lock"),
  scenePrompt:    text("scene_prompt"),  // cinematic prompt from sceneDesigner agent
  actionScore:    numeric("action_score"),

  // Asset URLs (populated as pipeline progresses)
  imageUrl:      text("image_url"),
  imageHash:     text("image_hash"),
  videoUrl:      text("video_url"),
  videoHash:     text("video_hash"),

  status: text("status").notNull().default("pending"),
  // pending | image_gen | image_done | video_gen | video_done | failed

  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [
  index("idx_clips_project_ep").on(t.projectId, t.episodeNum),
]);

export type Clip    = typeof clips.$inferSelect;
export type NewClip = typeof clips.$inferInsert;

// ── Cost Events ───────────────────────────────────────────────────────────────

export const costEvents = pgTable("cost_events", {
  id:        uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id").references(() => projects.id),
  jobId:     text("job_id"),

  stage:     text("stage").notNull(),     // story | script | critic | image | video | voice
  operation: text("operation").notNull(), // generate | upscale | cache_hit | retry
  provider:  text("provider").notNull(),  // byteplus-ark | elevenlabs | etc
  model:     text("model").notNull(),

  costUsd:      numeric("cost_usd", { precision: 10, scale: 6 }).notNull(),
  inputTokens:  integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  durationMs:   integer("duration_ms"),

  cacheHit:        boolean("cache_hit").notNull().default(false),
  idempotencyKey:  text("idempotency_key").unique(),
  metadata:        jsonb("metadata"),

  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [
  index("idx_cost_project").on(t.projectId),
  index("idx_cost_stage").on(t.stage),
  index("idx_cost_created").on(t.createdAt),
]);

export type CostEvent    = typeof costEvents.$inferSelect;
export type NewCostEvent = typeof costEvents.$inferInsert;

// ── Model Configs ─────────────────────────────────────────────────────────────

export const modelConfigs = pgTable("model_configs", {
  key:         text("key").primaryKey(),
  value:       text("value").notNull(),
  label:       text("label").notNull(),
  category:    text("category").notNull(), // llm | image | video | audio
  description: text("description"),
  updatedAt:   timestamp("updated_at").defaultNow().notNull(),
});

export type ModelConfig    = typeof modelConfigs.$inferSelect;
export type NewModelConfig = typeof modelConfigs.$inferInsert;

// ── AI Model Master List ───────────────────────────────────────────────────────

export const aiModels = pgTable("ai_models", {
  id:       uuid("id").primaryKey().defaultRandom(),
  name:     text("name").notNull().unique(), // model ID used in API calls
  label:    text("label").notNull(),          // human-readable display name
  category: text("category").notNull(),       // llm | image | video | audio
  tag:      text("tag"),                      // badge hint: Pro | Fast | Lite | T2I | I2I
  provider: text("provider"),                 // byteplus-ark | elevenlabs | etc.
  enabled:  boolean("enabled").notNull().default(true),
}, (t) => [
  index("idx_ai_models_category").on(t.category),
]);

export type AiModel    = typeof aiModels.$inferSelect;
export type NewAiModel = typeof aiModels.$inferInsert;

// ── AI Providers ──────────────────────────────────────────────────────────────

export const aiProviders = pgTable("ai_providers", {
  id:        uuid("id").primaryKey().defaultRandom(),
  slug:      text("slug").notNull().unique(),    // "byteplus-ark"
  name:      text("name").notNull(),             // "BytePlus Ark"
  baseUrl:   text("base_url").notNull(),
  apiKeyEnv: text("api_key_env").notNull(),      // env var name holding the key
  enabled:   boolean("enabled").notNull().default(true),
});

export type AiProvider    = typeof aiProviders.$inferSelect;
export type NewAiProvider = typeof aiProviders.$inferInsert;

// ── Provider Models (API-synced model catalog) ────────────────────────────────

export const providerModels = pgTable("provider_models", {
  id:               uuid("id").primaryKey().defaultRandom(),
  providerId:       uuid("provider_id").notNull().references(() => aiProviders.id),
  name:             text("name").notNull().unique(),   // versioned API model ID
  label:            text("label").notNull(),            // human-readable name from API
  category:         text("category").notNull(),         // llm | image | video | audio
  tag:              text("tag"),                        // Pro | Fast | T2I | I2I
  domain:           text("domain"),                     // LLM | VLM | ImageGeneration | VideoGeneration | 3DGeneration
  bpStatus:         text("bp_status"),                  // null=active, "Retiring", "Shutdown"
  taskTypes:        jsonb("task_types").$type<string[]>(),
  inputModalities:  jsonb("input_modalities").$type<string[]>(),
  outputModalities: jsonb("output_modalities").$type<string[]>(),
  structuredOutputs: boolean("structured_outputs"),
  functionCalling:  boolean("function_calling"),
  contextWindow:    integer("context_window"),
  enabled:          boolean("enabled").notNull().default(true),
}, (t) => [
  index("idx_provider_models_category").on(t.category),
  index("idx_provider_models_provider").on(t.providerId),
]);

export type ProviderModel    = typeof providerModels.$inferSelect;
export type NewProviderModel = typeof providerModels.$inferInsert;

// ── Character Library ─────────────────────────────────────────────────────────

export const characters = pgTable("characters", {
  id:               uuid("id").primaryKey().defaultRandom(),
  // ── Identity ──────────────────────────────────────────────────────────────
  name:             text("name").notNull(),
  gender:           text("gender"),
  ageRange:         text("age_range"),
  ethnicity:        text("ethnicity"),
  characterTrope:   text("character_trope"),
  emotionalType:    text("emotional_type"),
  socialClass:      text("social_class"),
  // ── Visual Anchor ─────────────────────────────────────────────────────────
  referenceImageUrl:  text("reference_image_url"),
  referenceImageHash: text("reference_image_hash"),
  faceDescription:  text("face_description"),
  hairDescription:  text("hair_description"),
  signatureOutfit:  text("signature_outfit"),
  colorPalette:     text("color_palette"),
  // ── Expression Signature ──────────────────────────────────────────────────
  defaultExpression: text("default_expression"),
  signatureEmotion:  text("signature_emotion"),
  shotStyle:         text("shot_style"),
  // ── Behavioral Signature ──────────────────────────────────────────────────
  recurringGesture: text("recurring_gesture"),
  speechPattern:    text("speech_pattern"),
  personalityTags:  jsonb("personality_tags").$type<string[]>(),
  // ── Narrative Anchor ──────────────────────────────────────────────────────
  coreWound:         text("core_wound"),
  signatureConflict: text("signature_conflict"),
  description:       text("description"),
  // ── Generated ─────────────────────────────────────────────────────────────
  appearancePrompt:  text("appearance_prompt"),
  portraitUrl:       text("portrait_url"),
  status:            text("status").notNull().default("draft"),
  createdAt:         timestamp("created_at").defaultNow().notNull(),
  updatedAt:         timestamp("updated_at").defaultNow().notNull(),
}, (t) => [
  index("idx_characters_status").on(t.status),
]);

export type Character    = typeof characters.$inferSelect;
export type NewCharacter = typeof characters.$inferInsert;
