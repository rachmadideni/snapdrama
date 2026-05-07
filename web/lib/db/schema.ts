import { pgTable, uuid, timestamp, text, jsonb } from "drizzle-orm/pg-core";

export const projects = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  status: text("status").notNull().default("draft"),
  jobId: text("job_id"),
  brief: jsonb("brief").notNull(),
  prompts: jsonb("prompts"),
  arc: jsonb("arc"),
  characterSheets: jsonb("character_sheets"),
  beatSheets: jsonb("beat_sheets"),
  voiceProfiles: jsonb("voice_profiles"),
  scripts: jsonb("scripts"),
  imageAssets: jsonb("image_assets"),
  characterRefs: jsonb("character_refs"),
  videoAssets: jsonb("video_assets"),
  audioAssets: jsonb("audio_assets"),
});

export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;
