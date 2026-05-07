import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { pgTable, uuid, timestamp, text, jsonb } from "drizzle-orm/pg-core";
import { eq } from "drizzle-orm";

const client = postgres(
  process.env.DATABASE_URL ?? "postgresql://snapdrama:snapdrama@localhost:5433/snapdrama",
);

// Minimal schema — mirror of web/lib/db/schema.ts projects table
export const projects = pgTable("projects", {
  id:             uuid("id").primaryKey(),
  status:         text("status").notNull().default("draft"),
  updatedAt:      timestamp("updated_at").defaultNow().notNull(),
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

export const db = drizzle(client, { schema: { projects } });

export async function saveProjectStage(
  projectId: string,
  data: Partial<{
    status: string;
    arc: unknown;
    beatSheets: unknown;
    voiceProfiles: unknown;
    scripts: unknown;
    criticReport: unknown;
  }>,
) {
  // Build partial update — only set fields that are provided
  // Use raw postgres client to avoid Drizzle type gymnastics on partial updates
  const updates: string[] = ['"updated_at" = NOW()'];
  const values: unknown[] = [];
  let idx = 1;

  if (data.status)        { updates.push(`"status" = $${idx++}`);           values.push(data.status); }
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
