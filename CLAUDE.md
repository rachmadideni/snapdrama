# SnapDrama — System Map

AI-native microdrama factory. Logline → 60-episode 9:16 vertical video series via autonomous multi-agent pipeline.

---

## Packages

### @snapdrama/db — Shared DB Schema
Path: `packages/db/`
Single source of truth for all Drizzle schema definitions. Both `web` and `worker` import from here.
- **Schema**: `packages/db/src/schema.ts` — all table definitions + TypeScript types
- **Factory**: `createDb(url)` → returns a Drizzle instance bound to the full schema
- `web` and `worker` each call `createDb(DATABASE_URL)` with their own connection
- `drizzle-kit` migrations run from `web/` — config points to `../packages/db/src/schema.ts`

### @mastra — AI Pipeline
Path: `mastra/`
Mastra workflow orchestration for all AI agents. Four sequential pipeline stages:
- **Story/Planning** — arc generation, beat sheets, continuity, critic scoring
- **Script Generation** — dialogue writing, voice profiling, script critique
- **Critic/Optimizer** — holistic critique, retention modeling, dataset signal extraction
- **Media Agents** — scene design, image gen, voice synth, video assembly, manifest

Entry: `mastra/index.ts` — single `Mastra` instance with all agents + workflows.
Schemas: `mastra/schemas.ts` — all Zod schemas for the full pipeline.

### @web — Operator Studio
Path: `web/`
Next.js 16 + React 19 + Tailwind v4 frontend. Operator UI for:
- Brief input form → trigger pipeline
- Live agent trace streaming (SSE)
- Arc review + beat sheet editing
- Episode pipeline dashboard
- Agent chat / manual steer

Mockups: `docs/MOCKUP_STORY_AGENT.md`

---

## Data Flow

```
Brief (logline, genre, tone, episodes, format)
  │
  ▼ @mastra storyPlanningWorkflow
Bible (arc, beatSheets[], score, characters, locations)
  │
  ▼ @mastra scriptGenerationWorkflow
ScriptPackage (charVoiceProfiles[], scripts[], batchScore)
  │
  ▼ @mastra criticOptimizerWorkflow
CriticReport (qualityScore, retentionCurve, datasetSignals, readyForMedia)
  │
  ▼ @mastra mediaAgentsWorkflow
MediaPackage (episodeAssets[], manifest.json → Cloudflare R2)
```

---

## Storage Layer

| Store | Purpose |
|-------|---------|
| Postgres + Drizzle | Bibles, ScriptPackages, CriticReports, MediaPackages |
| pgvector | Semantic memory: winning hooks, trope clichés, voice patterns, dataset signals |
| Redis + BullMQ | Job queue, distributed locks, agent job state |
| Cloudflare R2 | Video MP4s, audio MP3s, SRT/VTT subtitles, manifest.json, snapshots |

---

## Conventions

- **Package manager**: `npm` (not pnpm/yarn)
- **Language**: TypeScript 5+ strict, ES2022 modules
- **Schema validation**: Zod throughout — all LLM outputs use `structuredOutput: { schema }`
- **Monorepo**: npm workspaces (`package.json` at root)
- **Node**: 20+ LTS

---

## Environment Variables

```bash
# LLM
ANTHROPIC_API_KEY=

# Image gen (Fal.ai — free tier for POC)
FAL_KEY=

# Voice synth (ElevenLabs — 10k chars/month free)
ELEVENLABS_API_KEY=

# Cloudflare R2 storage
CF_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=snapdrama-assets
R2_PUBLIC_URL=https://pub-xxx.r2.dev

# DB (add when wiring real persistence)
DATABASE_URL=
REDIS_URL=
```

---

## Key Docs

- Architecture overview: `docs/OVERVIEW.md`
- Product requirements: `docs/PRD.md`
- UI mockups (Story Agent): `docs/MOCKUP_STORY_AGENT.md`
- Pipeline infographic: `docs/PIPELINE_INFOGRAPHIC.svg`
