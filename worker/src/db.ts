import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { pgTable, uuid, timestamp, text, jsonb, integer, boolean } from "drizzle-orm/pg-core";
import { eq, sql } from "drizzle-orm";

const client = postgres(
  process.env.DATABASE_URL ?? "postgresql://snapdrama:snapdrama@localhost:5433/snapdrama",
);

// Minimal schema — mirror of web/lib/db/schema.ts projects table
export const projects = pgTable("projects", {
  id:        uuid("id").primaryKey(),
  status:    text("status").notNull().default("draft"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
  title:     text("title"),
  theme:     text("theme"),
  hook:      text("hook"),
  twist:     text("twist"),
  arc:            jsonb("arc"),
  beatSheets:     jsonb("beat_sheets"),
  voiceProfiles:  jsonb("voice_profiles"),
  scripts:        jsonb("scripts"),
  imageAssets:    jsonb("image_assets"),
  videoAssets:    jsonb("video_assets"),
  audioAssets:    jsonb("audio_assets"),
  // Store criticReport in character_sheets column (available JSONB slot)
  characterSheets: jsonb("character_sheets"),
});

export const characterRefPacks = pgTable("character_ref_packs", {
  id:                  uuid("id").primaryKey(),
  projectId:           uuid("project_id").notNull(),
  characterId:         text("character_id").notNull(),
  version:             integer("version").notNull(),
  referenceImageUrl:   text("reference_image_url"),
  referenceImageHash:  text("reference_image_hash"),
  portraitUrl:         text("portrait_url"),
  portraitHash:        text("portrait_hash"),
  referenceGridUrl:    text("reference_grid_url"),
  referenceGridHash:   text("reference_grid_hash"),
  referenceFrameUrls:  jsonb("reference_frame_urls"),
  appearancePrompt:    text("appearance_prompt").notNull(),
  approved:            boolean("approved").notNull(),
});

export const modelConfigs = pgTable("model_configs", {
  key:      text("key").primaryKey(),
  value:    text("value").notNull(),
  category: text("category").notNull(),
});

export const clips = pgTable("clips", {
  id:         uuid("id").primaryKey(),
  projectId:  uuid("project_id").notNull(),
  episodeNum: integer("episode_num").notNull(),
  clipIndex:  integer("clip_index").notNull(),
  imageUrl:   text("image_url"),
  videoUrl:   text("video_url"),
});

export const db = drizzle(client, { schema: { projects, characterRefPacks, modelConfigs, clips } });

export async function saveClipImages(
  projectId: string,
  episodeImages: Array<{ episodeIndex: number; frames: Array<{ imageUrl: string }> }>,
): Promise<void> {
  for (const ep of episodeImages) {
    for (let idx = 0; idx < ep.frames.length; idx++) {
      const { imageUrl } = ep.frames[idx];
      if (!imageUrl || imageUrl.includes("placeholder")) continue;
      await db
        .update(clips)
        .set({ imageUrl })
        .where(sql`project_id = ${projectId} AND episode_num = ${ep.episodeIndex} AND clip_index = ${idx}`);
    }
  }
}

export async function loadClipImages(projectId: string): Promise<Record<string, string>> {
  const rows = await db
    .select({ episodeNum: clips.episodeNum, clipIndex: clips.clipIndex, imageUrl: clips.imageUrl })
    .from(clips)
    .where(eq(clips.projectId, projectId));
  const map: Record<string, string> = {};
  for (const r of rows) {
    if (r.imageUrl) map[`ep${r.episodeNum}_${r.clipIndex}`] = r.imageUrl;
  }
  return map;
}

export async function loadModelConfigs(): Promise<Array<{ key: string; value: string }>> {
  return db.select({ key: modelConfigs.key, value: modelConfigs.value }).from(modelConfigs);
}

export async function saveProjectStage(
  projectId: string,
  data: Partial<{
    status: string;
    title: string;
    theme: string;
    hook: string;
    twist: string;
    arc: unknown;
    beatSheets: unknown;
    voiceProfiles: unknown;
    scripts: unknown;
    criticReport: unknown;
  }>,
) {
  const updates: string[] = ['"updated_at" = NOW()'];
  const values: unknown[] = [];
  let idx = 1;

  if (data.status)        { updates.push(`"status" = $${idx++}`);           values.push(data.status); }
  if (data.title)         { updates.push(`"title" = $${idx++}`);            values.push(data.title); }
  if (data.theme)         { updates.push(`"theme" = $${idx++}`);            values.push(data.theme); }
  if (data.hook)          { updates.push(`"hook" = $${idx++}`);             values.push(data.hook); }
  if (data.twist)         { updates.push(`"twist" = $${idx++}`);            values.push(data.twist); }
  if (data.arc)           { updates.push(`"arc" = $${idx++}`);              values.push(JSON.stringify(data.arc)); }
  if (data.beatSheets)    { updates.push(`"beat_sheets" = $${idx++}`);      values.push(JSON.stringify(data.beatSheets)); }
  if (data.voiceProfiles) { updates.push(`"voice_profiles" = $${idx++}`);   values.push(JSON.stringify(data.voiceProfiles)); }
  if (data.scripts)       { updates.push(`"scripts" = $${idx++}`);          values.push(JSON.stringify(data.scripts)); }
  if (data.criticReport)  { updates.push(`"character_sheets" = $${idx++}`); values.push(JSON.stringify(data.criticReport)); }

  values.push(projectId);
  await client.unsafe(
    `UPDATE projects SET ${updates.join(", ")} WHERE id = $${idx}`,
    values as string[],
  );
}

// Auto-create characterRefPack records from arc.characters after story stage.
// Uses INSERT ... ON CONFLICT DO NOTHING — safe to call multiple times.
export async function upsertClips(
  projectId: string,
  clips: Array<{
    episodeNum: number;
    clipIndex: number;
    beatLabel: string;
    startSec: number;
    endSec: number;
    durationSec: number;
  }>,
): Promise<void> {
  if (!clips.length) return;

  for (const clip of clips) {
    const existing = await client.unsafe(
      `SELECT id FROM clips WHERE project_id = $1 AND episode_num = $2 AND clip_index = $3 LIMIT 1`,
      [projectId, String(clip.episodeNum), String(clip.clipIndex)] as string[],
    );
    if (existing.length > 0) continue;

    await client.unsafe(
      `INSERT INTO clips (id, project_id, episode_num, clip_index, beat_label, start_sec, end_sec, duration_sec, status, created_at, updated_at)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, 'pending', NOW(), NOW())`,
      [projectId, String(clip.episodeNum), String(clip.clipIndex), clip.beatLabel,
       String(clip.startSec), String(clip.endSec), String(clip.durationSec)] as string[],
    );
  }
  console.log(`[db] upserted ${clips.length} clips for project=${projectId}`);
}

export async function upsertCharacterRefPacks(
  projectId: string,
  characters: Array<{
    name: string;
    role?: string;
    age?: number;
    traits?: string[];
  }>,
): Promise<void> {
  if (!characters.length) return;

  for (const char of characters) {
    const characterId = char.name
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "");

    const promptParts = [char.name];
    if (char.role) promptParts.push(char.role);
    if (char.age)  promptParts.push(`age ${char.age}`);
    if (char.traits?.length) promptParts.push(char.traits.join(", "));
    const appearancePrompt = promptParts.join(", ");

    // Skip if record already exists (no unique constraint, use explicit check)
    const existing = await client.unsafe(
      `SELECT id FROM character_ref_packs WHERE project_id = $1 AND character_id = $2 LIMIT 1`,
      [projectId, characterId] as string[],
    );
    if (existing.length > 0) continue;

    await client.unsafe(
      `INSERT INTO character_ref_packs
         (id, project_id, character_id, version, appearance_prompt, approved, created_at)
       VALUES (gen_random_uuid(), $1, $2, 1, $3, false, NOW())`,
      [projectId, characterId, appearancePrompt] as string[],
    );
  }
  console.log(`[db] upserted ${characters.length} characterRefPacks for project=${projectId}`);
}

export async function loadCharacterRefPacks(projectId: string) {
  return db
    .select()
    .from(characterRefPacks)
    .where(eq(characterRefPacks.projectId, projectId));
}

export async function saveRefImageUrl(
  id: string,
  referenceImageUrl: string,
  referenceImageHash: string,
): Promise<void> {
  await client.unsafe(
    `UPDATE character_ref_packs SET reference_image_url = $1, reference_image_hash = $2 WHERE id = $3`,
    [referenceImageUrl, referenceImageHash, id] as string[],
  );
}

export async function loadCharsPendingGrid(projectId: string) {
  const rows = await db
    .select()
    .from(characterRefPacks)
    .where(eq(characterRefPacks.projectId, projectId));
  return rows.filter((r) => r.portraitUrl && !r.referenceGridUrl);
}

export async function saveGridFrameUrls(
  id: string,
  frameUrls: Record<string, string>,
  gridHash: string,
): Promise<void> {
  const firstUrl = Object.values(frameUrls)[0] ?? null;
  await client.unsafe(
    `UPDATE character_ref_packs
     SET reference_frame_urls = $1::jsonb,
         reference_grid_url   = $2,
         reference_grid_hash  = $3
     WHERE id = $4`,
    [JSON.stringify(frameUrls), firstUrl, gridHash, id] as string[],
  );
}

export async function savePortraitUrl(
  id: string,
  portraitUrl: string,
  portraitHash: string,
): Promise<void> {
  await client.unsafe(
    `UPDATE character_ref_packs SET portrait_url = $1, portrait_hash = $2 WHERE id = $3`,
    [portraitUrl, portraitHash, id] as string[],
  );
}

export async function insertCostEvent(event: {
  projectId: string;
  jobId: string;
  stage: string;
  operation: string;
  provider: string;
  model: string;
  costUsd: number;
}): Promise<void> {
  await client.unsafe(
    `INSERT INTO cost_events (id, project_id, job_id, stage, operation, provider, model, cost_usd, created_at)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7::numeric, NOW())`,
    [event.projectId, event.jobId, event.stage, event.operation,
     event.provider, event.model, event.costUsd.toFixed(6)] as string[],
  );
}

export async function loadProjectStage(projectId: string) {
  const rows = await db
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  return {
    arc: row.arc ?? null,
    beatSheets: row.beatSheets ?? null,
    voiceProfiles: row.voiceProfiles ?? null,
    scripts: row.scripts ?? null,
    criticReport: row.characterSheets ?? null,
  };
}
