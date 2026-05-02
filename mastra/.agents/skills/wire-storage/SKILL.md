---
name: wire-storage
description: "Guide to replace TODO stubs with real storage implementations in SnapDrama: Drizzle ORM (Postgres), pgvector memory, and Cloudflare R2 uploads. Use when wiring actual persistence into any pipeline stage."
metadata:
  author: SnapDrama
  version: "1.0.0"
---

# Wiring Real Storage

SnapDrama has three storage targets. All tools have `// TODO` stubs — this skill shows how to replace them.

## Storage map

| What | Where | Tool file |
|------|-------|-----------|
| Cloudflare R2 (media files) | `tools/media-agents.ts` | `uploadToR2()` helper |
| Postgres via Drizzle (Bibles, Scripts, Reports) | any `persistStep` | `db.insert()` |
| pgvector (memory / dataset signals) | `tools/story-planning.ts`, `tools/critic-optimizer.ts` | embed + cosine query |

---

## 1. Cloudflare R2 uploads

R2 client already configured in `mastra/tools/media-agents.ts`. Use the `uploadToR2` helper — do not create a new S3Client.

```typescript
import { uploadToR2 } from "./media-agents";

// Replace TODO stub:
const url = await uploadToR2(
  `videos/ep${episodeIndex}_${Date.now()}.mp4`,
  videoBuffer,            // Buffer from FFmpeg output
  "video/mp4",
);
```

**Key env vars** (set in `.env` / Cloudflare Worker secrets):
```
CF_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=snapdrama-assets
R2_PUBLIC_URL=https://pub-xxx.r2.dev
```

**Content-type map:**
| Asset | Key pattern | Content-Type |
|-------|-------------|-------------|
| MP4 video | `videos/ep{n}_{ts}.mp4` | `video/mp4` |
| MP3 audio | `audio/ep{n}_{ts}.mp3` | `audio/mpeg` |
| SRT subtitle | `series/{id}/ep{n}.srt` | `text/plain` |
| VTT subtitle | `series/{id}/ep{n}.vtt` | `text/vtt` |
| Manifest | `series/{id}/manifest.json` | `application/json` |
| Thumbnail | `thumbs/ep{n}_{ts}.jpg` | `image/jpeg` |

---

## 2. Postgres via Drizzle

Install deps first:
```bash
npm install drizzle-orm pg
npm install -D drizzle-kit @types/pg
```

Create `mastra/db/client.ts`:
```typescript
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
export const db = drizzle(pool);
```

Create `mastra/db/schema.ts` (Drizzle table definitions):
```typescript
import { pgTable, text, jsonb, integer, timestamp, uuid } from "drizzle-orm/pg-core";

export const bibles = pgTable("bibles", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id").notNull(),
  version: integer("version").notNull().default(1),
  brief: jsonb("brief").notNull(),
  arc: jsonb("arc").notNull(),
  beatSheets: jsonb("beat_sheets").notNull(),
  finalScore: jsonb("final_score").notNull(),
  iterations: integer("iterations").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const scriptPackages = pgTable("script_packages", {
  id: uuid("id").primaryKey().defaultRandom(),
  bibleId: uuid("bible_id").notNull(),
  scripts: jsonb("scripts").notNull(),
  batchScore: jsonb("batch_score").notNull(),
  iterations: integer("iterations").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const criticReports = pgTable("critic_reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  bibleId: uuid("bible_id").notNull(),
  qualityScore: jsonb("quality_score").notNull(),
  retentionCurve: jsonb("retention_curve").notNull(),
  datasetSignals: jsonb("dataset_signals").notNull(),
  readyForMedia: text("ready_for_media").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const mediaPackages = pgTable("media_packages", {
  id: uuid("id").primaryKey().defaultRandom(),
  bibleId: uuid("bible_id").notNull(),
  manifest: jsonb("manifest").notNull(),
  episodeAssets: jsonb("episode_assets").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});
```

Wire `persistStep` in any workflow:
```typescript
import { db } from "../db/client";
import { bibles } from "../db/schema";

// Replace TODO in persistStep:
const [row] = await db.insert(bibles).values({
  projectId: "...",  // from context
  brief: inputData.brief,
  arc: inputData.arc,
  beatSheets: inputData.beatSheets,
  finalScore: inputData.finalScore,
  iterations: inputData.iterations,
}).returning();
```

---

## 3. pgvector (semantic memory)

Used by `memoryLookupTool` (story-planning) and `signalStoreTool` (critic-optimizer).

Install:
```bash
npm install @pgvector/drizzle
```

Add to Drizzle schema:
```typescript
import { vector } from "@pgvector/drizzle";

export const memorySignals = pgTable("memory_signals", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: text("kind").notNull(),
  snippet: text("snippet").notNull(),
  embedding: vector("embedding", { dimensions: 1536 }).notNull(),
  qualityScore: integer("quality_score").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});
```

**Embed + insert** (replace `signalStoreTool` stub):
```typescript
import OpenAI from "openai";

const openai = new OpenAI();

async function embedAndStore(snippet: string, kind: string, score: number) {
  const { data } = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: snippet,
  });
  await db.insert(memorySignals).values({
    kind,
    snippet,
    embedding: data[0].embedding,
    qualityScore: Math.round(score),
  });
}
```

**Cosine similarity search** (replace `memoryLookupTool` stub):
```typescript
import { cosineDistance, desc, gt } from "drizzle-orm";

async function queryMemory(queryText: string, topK = 5) {
  const { data } = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: queryText,
  });
  const queryEmbedding = data[0].embedding;

  return db
    .select()
    .from(memorySignals)
    .where(gt(cosineDistance(memorySignals.embedding, queryEmbedding), 0.3))
    .orderBy(desc(cosineDistance(memorySignals.embedding, queryEmbedding)))
    .limit(topK);
}
```

**Postgres setup** (run once):
```sql
CREATE EXTENSION IF NOT EXISTS vector;
CREATE INDEX ON memory_signals USING hnsw (embedding vector_cosine_ops);
```

---

## Order of wiring (recommended)

1. **R2 uploads** — fastest to wire, no schema migration needed
2. **Drizzle `persistStep`** — run `drizzle-kit push` to create tables
3. **pgvector memory** — requires extension + HNSW index setup

Run migrations:
```bash
npx drizzle-kit push   # push schema to Postgres
npx drizzle-kit studio  # optional: visual DB browser
```
