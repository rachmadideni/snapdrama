# 08 — Storage Schema

## Why Schema Matters Now

Current state: single `projects` table with everything as JSONB. Works for MVP. Breaks at:

- 5+ projects (querying becomes pain)
- First operator regression (no audit trail)
- First cross-project asset reuse (no shared index)
- First analytics query ("which hooks worked best?")

**Migrate to normalized schema before project #5.**

---

## Storage Layer Topology

```
┌──────────────────────────────────────────────────────────────┐
│  PRIMARY DB — Postgres + Drizzle                             │
│  ───────────────────────────────                             │
│  - Projects, briefs, bibles, scripts, critiques              │
│  - Reference packs (character, location)                     │
│  - Cost events                                               │
│  - Cache index                                               │
│  - Notifications, lock breaks, prompt versions               │
└──────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────┐
│  VECTOR DB — pgvector extension on same Postgres             │
│  ───────────────────────────────                             │
│  - Episode summaries (embeddings)                            │
│  - Character dialogue patterns                               │
│  - Tropes / hooks library                                    │
│  - Scene descriptions                                        │
└──────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────┐
│  CACHE — Redis                                               │
│  ───────────────────────────────                             │
│  - LLM/image/video result cache (Tier 2)                     │
│  - BullMQ job state                                          │
│  - Distributed locks (e.g. character_ref_pack generation)    │
│  - Rate limit counters                                       │
└──────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────┐
│  OBJECT STORAGE — MinIO (dev) / Cloudflare R2 (prod)         │
│  ───────────────────────────────                             │
│  - Reference images, character grids                         │
│  - Generated images, videos, audio                           │
│  - Manifests (.json, .vtt, .srt)                             │
│  - Large LLM outputs (truncated in DB, full in R2)           │
└──────────────────────────────────────────────────────────────┘
```

---

## Postgres Schema (Normalized)

### Core Project Tables

```sql
-- Root entity
CREATE TABLE projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  status text NOT NULL DEFAULT 'draft',  -- draft | running | completed | failed | paused
  current_stage text,  -- story | script | critic | media | published
  mode text NOT NULL DEFAULT 'draft',     -- draft | production
  budget_cap_usd numeric(10, 2),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  created_by text,  -- operator email/id
  metadata jsonb
);

-- Brief (input)
CREATE TABLE briefs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  payload jsonb NOT NULL,  -- BriefSchema
  fingerprint text NOT NULL,  -- sha256 for cache key
  created_at timestamptz DEFAULT now()
);

CREATE UNIQUE INDEX idx_briefs_project ON briefs(project_id);
```

### Stage Outputs

```sql
-- Story stage output
CREATE TABLE bibles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  version int NOT NULL DEFAULT 1,
  arc jsonb NOT NULL,
  beat_sheets jsonb NOT NULL,  -- array of BeatSheet
  characters jsonb NOT NULL,
  locations jsonb NOT NULL,
  quality_score jsonb NOT NULL,
  prompt_fingerprint text NOT NULL,
  input_fingerprint text NOT NULL,  -- = briefs.fingerprint
  generated_by text,  -- agent name + version
  cost_usd numeric(10, 4),
  duration_ms int,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_bibles_project ON bibles(project_id, version);

-- Script stage output
CREATE TABLE script_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  bible_id uuid NOT NULL REFERENCES bibles(id),
  version int NOT NULL DEFAULT 1,
  voice_profiles jsonb NOT NULL,
  batch_score jsonb NOT NULL,
  prompt_fingerprint text NOT NULL,
  cost_usd numeric(10, 4),
  duration_ms int,
  created_at timestamptz DEFAULT now()
);

-- Each episode script normalized for query/edit
CREATE TABLE scripts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  script_package_id uuid NOT NULL REFERENCES script_packages(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id),
  episode_num int NOT NULL,
  title text,
  hook text,
  scenes jsonb NOT NULL,  -- array of Scene with dialogue
  raw_text text,  -- denormalized, full episode text for search
  edited_by_operator boolean DEFAULT false,
  prompt_fingerprint text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX idx_scripts_project_ep ON scripts(project_id, episode_num);
CREATE INDEX idx_scripts_search ON scripts USING gin(to_tsvector('english', raw_text));

-- Critic output
CREATE TABLE critic_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  script_package_id uuid NOT NULL REFERENCES script_packages(id),
  quality_score jsonb NOT NULL,
  retention_curve jsonb NOT NULL,
  dataset_signals jsonb,
  flags jsonb NOT NULL,
  ready_for_media boolean NOT NULL,
  cost_usd numeric(10, 4),
  duration_ms int,
  created_at timestamptz DEFAULT now()
);

-- Media stage output
CREATE TABLE media_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  script_package_id uuid NOT NULL REFERENCES script_packages(id),
  manifest_url text,
  total_duration_ms int,
  total_cost_usd numeric(10, 4),
  created_at timestamptz DEFAULT now()
);
```

### Per-Asset Tables (Granular for Query)

```sql
-- Each scene asset (image / video / audio) is queryable
CREATE TABLE scene_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  media_package_id uuid NOT NULL REFERENCES media_packages(id) ON DELETE CASCADE,
  project_id uuid NOT NULL,
  episode_num int NOT NULL,
  scene_id text NOT NULL,
  asset_type text NOT NULL,  -- image | video | audio | subtitle
  r2_path text NOT NULL,
  hash text NOT NULL,
  duration_ms int,
  provider text,
  model text,
  cost_usd numeric(10, 4),
  metadata jsonb,  -- prompt used, params, refs, etc
  degraded boolean DEFAULT false,
  degradation_reason text,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_scene_assets_project_ep ON scene_assets(project_id, episode_num);
CREATE INDEX idx_scene_assets_hash ON scene_assets(hash);
CREATE INDEX idx_scene_assets_type ON scene_assets(asset_type);
```

### Reference Packs (Consistency)

```sql
CREATE TABLE character_ref_packs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  character_id text NOT NULL,
  version int NOT NULL DEFAULT 1,

  reference_image_url text NOT NULL,
  reference_image_hash text NOT NULL,
  reference_grid_url text,
  reference_grid_hash text,

  appearance_prompt text NOT NULL,
  voice_profile jsonb NOT NULL,
  speech_patterns jsonb,
  personality_tags jsonb,
  emotional_range text,

  face_descriptor real[],  -- pgvector or float array for face similarity
  created_at timestamptz DEFAULT now(),
  UNIQUE (project_id, character_id, version)
);

CREATE TABLE location_ref_packs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  location_id text NOT NULL,
  version int NOT NULL DEFAULT 1,
  reference_image_url text NOT NULL,
  reference_image_hash text NOT NULL,
  context_images jsonb,
  appearance_prompt text NOT NULL,
  lighting_profile text,
  color_grade text,
  created_at timestamptz DEFAULT now(),
  UNIQUE (project_id, location_id, version)
);

CREATE TABLE lock_breaks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id),
  ref_type text NOT NULL,  -- character | location
  ref_id text NOT NULL,
  from_version int NOT NULL,
  to_version int NOT NULL,
  effective_episode int NOT NULL,
  reason text,
  approved_by text,
  created_at timestamptz DEFAULT now()
);
```

### Cost & Cache Tracking

```sql
-- See 06_cost_economics.md for full schema
CREATE TABLE cost_events (...);

-- Cache index (Tier 3 — Postgres)
CREATE TABLE generated_artifacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cache_key text UNIQUE NOT NULL,
  stage text NOT NULL,
  input_hash text NOT NULL,
  prompt_version text NOT NULL,
  model_id text NOT NULL,
  output_blob jsonb,
  output_r2_path text,
  cost_usd numeric(10, 4),
  scope text DEFAULT 'project',  -- project | org | global
  used_in_projects uuid[] DEFAULT '{}',
  generated_at timestamptz DEFAULT now(),
  last_used_at timestamptz DEFAULT now(),
  use_count int DEFAULT 0
);

CREATE INDEX idx_artifacts_lookup ON generated_artifacts(cache_key);
CREATE INDEX idx_artifacts_stage ON generated_artifacts(stage, last_used_at);
```

### Operational

```sql
CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid REFERENCES projects(id),
  type text NOT NULL,
  severity text NOT NULL,  -- info | warning | critical
  message text NOT NULL,
  metadata jsonb,
  read_at timestamptz,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE prompt_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_name text NOT NULL,
  version text NOT NULL,
  fingerprint text NOT NULL,
  body text NOT NULL,
  meta jsonb,
  created_at timestamptz DEFAULT now(),
  UNIQUE (agent_name, version)
);
-- Mirror of filesystem prompts/, populated on deploy. For audit/history if files deleted.
```

---

## pgvector Tables

```sql
CREATE EXTENSION IF NOT EXISTS vector;

-- Episode-level memory for RAG
CREATE TABLE episode_memory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id),
  episode_num int NOT NULL,
  scope text NOT NULL,  -- 'character' | 'location' | 'plot' | 'hook' | 'trope'
  ref_id text,           -- characterId, locationId, etc
  content text NOT NULL,
  embedding vector(1536),  -- OpenAI ada-002 dim, adjust per provider
  metadata jsonb,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_episode_memory_embedding
  ON episode_memory USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

CREATE INDEX idx_episode_memory_project ON episode_memory(project_id, scope);

-- Cross-project library: winning hooks, common tropes
CREATE TABLE pattern_library (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pattern_type text NOT NULL,  -- hook | trope | voice_pattern | scene_template
  content text NOT NULL,
  embedding vector(1536),
  source_project_id uuid,
  effectiveness_score numeric(4, 2),  -- avg quality score across uses
  use_count int DEFAULT 0,
  metadata jsonb,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX idx_pattern_embedding
  ON pattern_library USING ivfflat (embedding vector_cosine_ops);
```

---

## R2 Object Layout

```
{bucket}/
├── projects/
│   └── {projectId}/
│       ├── refs/
│       │   ├── characters/
│       │   │   └── {characterId}/
│       │   │       └── v{N}/
│       │   │           ├── portrait.png
│       │   │           ├── grid.png
│       │   │           └── thumbnail.webp
│       │   └── locations/
│       │       └── {locationId}/
│       │           └── v{N}/
│       │               ├── ref.png
│       │               ├── wide.png
│       │               ├── medium.png
│       │               └── detail.png
│       │
│       ├── episodes/
│       │   └── ep-{N}/
│       │       ├── manifest.json
│       │       ├── scenes/
│       │       │   └── scene-{id}/
│       │       │       ├── image.png
│       │       │       ├── image-enhanced.png
│       │       │       ├── video.mp4
│       │       │       └── audio.mp3
│       │       ├── subtitles.vtt
│       │       ├── subtitles.srt
│       │       └── final.mp4
│       │
│       └── exports/
│           ├── series-manifest.json
│           └── all-episodes.zip
│
└── shared/
    ├── stock/
    │   ├── locations/  (reusable backgrounds)
    │   └── sfx/        (sound effects library)
    └── voices/         (voice clone references)
```

**Path conventions:**
- All paths lowercase + dash-separated
- Versioned content uses `v{N}` directory
- Hash in filename when content-addressable: `image-{hash8}.png`
- ZIP exports go to `exports/`, not in episode folders (separate lifecycle)

---

## Migration from Current State

### Phase 1: Schema Up

```bash
# Generate migration from new Drizzle schema
cd web
npx drizzle-kit generate
npx drizzle-kit push  # for dev

# Apply
npx drizzle-kit migrate
```

### Phase 2: Backfill from JSONB

```sql
-- Existing projects.{arc, beatSheets, etc} → split into normalized tables
INSERT INTO bibles (project_id, arc, beat_sheets, characters, locations, ...)
SELECT id, arc, beat_sheets, characters, locations, ...
FROM projects
WHERE arc IS NOT NULL;

-- Repeat for scripts, critic_reports, media_packages
```

### Phase 3: Dual-Write Period

For 1 week: write to both old JSONB columns and new tables. Verify reads match. Then drop old columns.

### Phase 4: Drop Old Columns

```sql
ALTER TABLE projects DROP COLUMN arc;
ALTER TABLE projects DROP COLUMN beat_sheets;
-- etc
```

---

## Indices & Performance

| Index | Why |
|-------|-----|
| `idx_briefs_project` (unique) | One brief per project |
| `idx_bibles_project (project_id, version)` | Latest bible lookup |
| `idx_scripts_project_ep` | Episode-by-episode access |
| `idx_scripts_search` (gin) | Full-text search dialog |
| `idx_scene_assets_project_ep` | Asset-by-episode |
| `idx_scene_assets_hash` | Dedup check |
| `idx_artifacts_lookup` (unique) | Cache lookup hot path |
| `idx_episode_memory_embedding` (ivfflat) | RAG queries |
| `idx_cost_events_project` + `_stage` | Cost rollups |

**Maintenance:**
- `REINDEX` quarterly on heavy-write tables
- `VACUUM ANALYZE` weekly
- `REFRESH MATERIALIZED VIEW project_cost_summary` after each pipeline run

---

## Backup Strategy

| What | Frequency | Retention | Where |
|------|-----------|-----------|-------|
| Postgres full dump | Daily | 30 days | R2 + offsite |
| Postgres WAL ship | Continuous | 7 days | R2 |
| R2 → backup bucket replica | Real-time | 90 days | Different region |
| Prompt files | Per commit | Forever | Git |

---

## Backlog

- [ ] Write Drizzle schema for all new tables
- [ ] Generate + apply migrations
- [ ] Build backfill script for existing JSONB data
- [ ] Dual-write period (1 week)
- [ ] Drop old JSONB columns
- [ ] Set up pgvector extension + indices
- [ ] Implement R2 path conventions in upload helpers
- [ ] Add `project_cost_summary` materialized view + refresh hook
- [ ] Configure backup cron + R2 replication
