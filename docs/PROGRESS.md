# SnapDrama — Development Progress
# Last updated: 2026-05-07
# Ref: docs/OPTIMIZED_WORKFLOW_PLAN.md

Legend: ✅ done · 🔄 in progress · ⏳ not started · ❌ blocked

---

## Sprint 0 — Foundation
**Target:** adapters working, DB migrated, pipeline persistence wired
**Status:** ✅ Complete (2026-05-07)

- [x] S0.1a  BytePlus LLM adapter (`mastra/lib/providers/llm/byteplus-ark.ts`)
- [x] S0.1b  BytePlus Image adapter (`mastra/lib/providers/image/byteplus-image.ts`)
  - [x] Seedream-4.0 t2i (`seedream-4-0-250828`)
  - [x] SeedEdit-3 i2i (`seededit-3-0-i2i-250628`)
- [x] S0.1c  BytePlus Video adapter (`mastra/lib/providers/video/byteplus-video.ts`)
  - [x] POST `/contents/generations/tasks` (submit)
  - [x] GET `/contents/generations/tasks/{id}` (poll loop)
  - [x] Model: `seedance-1-5-pro-251215`
- [x] S0.2a  DB schema: `character_ref_packs` table
- [x] S0.2b  DB schema: `location_ref_packs` table
- [x] S0.2c  DB schema: `clips` table (per scene clip)
- [x] S0.2d  DB schema: `cost_events` table
- [x] S0.2e  Drizzle migration: generate ✅ · push ✅
- [x] S0.3a  BullMQ: add `media-image` queue (concurrency: 10)
- [x] S0.3b  BullMQ: add `media-video` queue (concurrency: 2)
- [x] S0.3c  BullMQ: add `media-audio` queue (concurrency: 5)

### S0.4 — DB Persistence (pipeline stages save to DB)
- [x] S0.4a  `pipeline.job.ts`: after story stage → upsert `projects.arc` + `projects.beatSheets`
- [x] S0.4b  `pipeline.job.ts`: after script stage → upsert `projects.scripts` + `projects.voiceProfiles`
- [x] S0.4c  `pipeline.job.ts`: after critic stage → upsert `projects.criticReport`
- [x] S0.4d  `pipeline.job.ts`: resume-from-DB — load Bible/ScriptPackage from DB, skip re-running stages
- [x] S0.4e  `pipeline/start` API: create project record at job start, return `projectId` alongside `jobId`
- [x] S0.4f  Worker: `projectId` in job data, passed to all DB writes via `worker/src/db.ts`
- [x] S0.4g  DB schema: add `title`, `theme`, `hook`, `twist` columns to `projects` table
             → extract from `projects.arc` after story stage, store as dedicated columns
             → enables project list/search by title + display in dashboard without parsing arc JSONB
             → DB migration: `drizzle-kit generate` + push

### S0.5 — UI Bug Fixes
- [x] S0.5a  `worker/src/queues.ts`: `bible?: { arc? }` added to `PipelineJobResult`
- [x] S0.5b  `pipeline.job.ts`: all stages return `bible.arc` in result — fixes LIVE PREVIEW
- [x] S0.5c  `web/app/studio/review/page.tsx`: shows actual arc data (title, theme, hook, twist)
             + "Run Critic" and "Continue to Media" buttons with projectId passed for resume

---

## Sprint 1 — CharRefPack Automation
**Target:** auto-gen character + location refs, operator review UI
**Depends on:** Sprint 0 complete
**Status:** ✅ Complete (S1.3b skipped — low priority, can do in Sprint 2)

### S1.1 — Portrait Gen (Seedream-4 t2i)
- [x] S1.1a-1  `worker/src/db.ts`: `characterRefPacks` table + `loadCharacterRefPacks()` + `savePortraitUrl()` + `insertCostEvent()`
- [x] S1.1a-2  `mastra/index.ts`: re-export `byteplusImageProvider`
- [x] S1.1a-3  `worker/src/queues.ts`: add `"portrait-gen"` to `PipelineJobType`
- [x] S1.1a-4  `worker/src/jobs/portrait-gen.job.ts` (NEW): full handler — load chars, call Seedream-4 t2i, R2 upload, save URL+hash, log cost
- [x] S1.1a-5  `worker/src/jobs/pipeline.job.ts`: wire `case "portrait-gen"` → `processPortraitGenJob`
- [x] S1.1b    UI: Screen C portrait gen panel ✅ 2026-05-07
  - [x] `web/lib/queue.ts`: add `"portrait-gen"` + `"browser-image-gen"` to web `PipelineJobType`
  - [x] `web/app/api/project/[id]/character-refs/route.ts` — GET character refs list
  - [x] `web/app/api/project/[id]/portrait-gen/route.ts` — POST enqueue portrait-gen job
  - [x] `web/app/api/project/[id]/character-refs/[packId]/approve/route.ts` — PATCH approve
  - [x] `web/app/studio/production/[projectId]/refs/page.tsx` — Server Component page
  - [x] `web/components/studio/char-ref-panel.tsx` — "Generate All" + PortraitProgressBar
  - [x] `web/components/studio/character-ref-card.tsx` — per-character card (portrait/placeholder, approve)
  - [x] `web/components/studio/portrait-progress-bar.tsx` — polls job status 0–100%

### S1.2 — Reference Grid ✅ 2026-05-07
- [x] S1.2a  Reference grid gen: SeedEdit-3 i2i × 9 angles per character (p-limit 3 concurrent)
             → `worker/src/jobs/grid-gen.job.ts`; angles: front_full, front_upper, face_close, quarter_left, profile_left, quarter_right, profile_right, back_full, back_upper
- [x] S1.2b  Individual frame URLs stored in `character_ref_packs.reference_frame_urls` JSONB
             → schema + `0002_grid_frame_urls.sql` migration; `saveGridFrameUrls()` helper
             → UI: 3×3 grid display in CharacterRefCard; "Generate Grids" button in CharRefPanel

### S1.3 — Workflow Integration
- [x] S1.3a  Auto-create `character_ref_packs` from `bible.arc.characters` ✅ 2026-05-08
             → `upsertCharacterRefPacks()` in `worker/src/db.ts`
             → triggered in `pipeline.job.ts` after: story, critic, inject-arc stages
             → builds `appearancePrompt` from `name + role + age + traits`
             → idempotent: skips existing records (no duplicate inserts)
- [ ] S1.3b  `locationRefPackWorkflow`: Bible.locations → location refs
- [x] S1.3c  Trigger: wired to story + critic + inject-arc stages

### S1.4 — Full Review UI ✅ 2026-05-08
- [x] S1.4a  Screen C complete: "Approve All" + "Start Media Pipeline →" ✅
             → `web/app/api/project/[id]/approve-all-refs/route.ts` — set approved=true WHERE portraitUrl IS NOT NULL
             → `web/app/api/project/[id]/start-media/route.ts` — enqueue "media" job, return jobId
             → `CharRefPanel`: "Approve All" shown when all have portraits; "Start Media →" shown when all approved
             → On start media: navigate to `/studio/generating?jobId=XXX`

### Schema Fixes (2026-05-08 — 2026-05-09) ✅
- [x] `mastra/schemas.ts`: `dialogue` union — add `{ speaker, line }[]` object array form
- [x] `mastra/schemas.ts`: `RetentionPredSchema` — add `number[]` form → average
- [x] `web/lib/minio.ts`: multi-provider support (B2 → R2 → MinIO priority)
- [x] `web/components/studio/image-lightbox.tsx`: carousel lightbox for portrait + grid frames
- [x] `web/components/studio/character-ref-card.tsx`: 3:4 portrait ratio, better layout, lightbox trigger
- [x] Ref photo upload (R2-backed) → SeedEdit i2i mode toggle per character
- [x] portrait-gen + grid-gen: auto-fallback t2i if SeedEdit i2i model unavailable
- [x] `SeriesCritiqueSchema`: `seriesCoherence`, `originalityScore`, `overallSeries` → `safeNum()` preprocess (NaN → default 70)
- [x] `SceneDescriptionSchema`: `beatKind` optional default "SETUP"; `cameraAngle` string transform (compound values → enum)
- [x] `ScriptLineSchema`: `durationHint` preprocess (NaN → 3); `character` alias for `speaker`
- [x] `dialogue` union object array: `durationHint` preprocess (NaN → undefined)
- [x] `LineTimingSchema`: `speaker` optional default "CHARACTER"; fields use `z.coerce`
- [x] `EpisodeVoiceSchema`: `voiceModel` optional default "stub"
- [x] `getCriticReport()` in pipeline.job.ts — resume from DB, skip re-running critic if already stored
- [x] Image gen confirmed working in media pipeline: `ep=1 beat=SETUP model=seedream-4-0`

---

## UI Overhaul — App Shell Layout ⚡ HIGH PRIORITY
**Target:** fixed sidebar + updated header shell matching product design reference
**Status:** 🔄 In progress

- [x] UI.1  Fixed left sidebar (`web/components/studio/app-sidebar.tsx`)
             → Logo, "+ New Project" CTA button
             → Nav: Dashboard, Projects, Episodes, Templates, Characters, Voice & Audio, Media Library, Analytics, AI Tools
             → Bottom: "Upgrade to Pro" card + user profile strip
- [x] UI.2  Top header in main content area (`web/app/studio/layout.tsx`)
             → Left: back button + page title + subtitle
             → Right: AI Credits chip (Coins icon, amber), notification bell, user avatar
- [x] UI.3  Workflow navigation tabs — existing `PipelineTabs` preserved inside new layout
             → State management (activeStage, activeStep, onStageChange, onStepChange) untouched
- [ ] UI.4  Root page (`app/page.tsx`) — add sidebar shell to match studio pages (follow-up after UI.1–UI.3)

---

## Sprint 2 — Scene Design + Storyboard Gate + Image Gen
**Target:** automated cinematic prompts, optional storyboard preview, image gen
**Depends on:** Sprint 1 complete
**Status:** 🔄 In progress

- [x] S2.1a  Clip seeder: `beatSheetsToClips()` in `pipeline.job.ts` → upsert `clips` table after story stage
             → duration targets: HOOK 8s, SETUP 9s, RISE 12s, TURN 13s, PEAK 10s, CLIFF 5s
             → idempotent: skip existing `(project_id, episode_num, clip_index)`
- [x] S2.1b  `clips` table already had all fields (Sprint 0 schema) — no schema change needed
- [x] S2.2a  CHARACTER BIBLE injected in `sceneDesignStep` from `bible.arc.characters`
             → format: `- Name (role, age): traits`
             → camera vocabulary + costume lock instruction added to prompt
- [ ] S2.2b  Prompt: camera vocab inline in sceneDesignStep (no separate .md file)
- [ ] S2.3a  Storyboard formatter ⏳
- [ ] S2.3b  CHARACTER BIBLE from CharRefPack.appearancePrompt (currently from arc.characters) ⏳
- [ ] S2.3c  UI: "Preview Storyboard" toggle per episode (production mode only) ⏳
- [x] S2.4a  `imageGenerateTool` → BytePlus Seedream-4 t2i (replace Fal.ai stub)
             → auto-fallback: if `referenceImageUrl` → SeedEdit-3 i2i; 404 fallback → t2i
             → download BytePlus temp URL → upload to R2; returns R2 public URL
- [x] S2.4b  `referenceImageUrl` param added to `imageGenerateTool` for CharRefPack i2i
- [x] S2.4c  Costume lock + CHARACTER BIBLE injected via sceneDesignStep prompt

---

## Sprint LC — Language & Cultural Localization
**Target:** brief.language drives character names, dialogue, locations, cultural hooks
**Depends on:** Sprint 2 complete (agents sudah ada)
**Status:** ⏳ Backlog

- [ ] S-LC.1  `arcGeneratorAgent` + `beatPlannerAgent`: inject language cultural context
              → `en`: Western names, international locations, corporate/thriller hooks
              → `id`: Indonesian names (Rina, Dewi, Arif), Jakarta/Bali/Jogja, sinetron class-gap
- [ ] S-LC.2  `dialogueWriterAgent`: enforce dialogue language from `brief.language`
              → all dialogue in target language; natural formal-casual mix for ID
- [ ] S-LC.3  `dialogueStyle` field added to Brief: `"pure" | "code-switching"`
              → code-switching = natural English loanwords in ID dialogue ("Seriously, Ren?")
- [ ] S-LC.4  Cultural genre variant mapping: genre + language → execution template
              → `"revenge"` + `"id"` → boss/maid class-gap sinetron
              → `"revenge"` + `"en"` → corporate thriller, office power dynamics
- [ ] S-LC.5  Auto-detect logline language → auto-suggest `brief.language`
- [ ] S-LC.6  `subtitleLanguage` field (separate from `language`) → bilingual export support
- [ ] S-LC.7  Location specificity per language+genre: injected cultural setting templates

---

## Sprint 3 — Parallel Video + Stitch + UI
**Target:** full clip generation, auto-stitch, episode preview UI
**Depends on:** Sprint 2 complete
**Status:** ⏳

- [ ] S3.1a  Video gen job: POST `/contents/generations/tasks` Seedance-1.5-pro
- [ ] S3.1b  Video gen poll: GET task status until "succeeded"
- [ ] S3.1c  `--duration` + `--camerafixed` flags in text prompt
- [ ] S3.2a  Parallel dispatch: after all clip images done → fan-out video+voice+subtitle
- [ ] S3.2b  Parallel: video gen per clip (media-video queue)
- [ ] S3.2c  Parallel: voice synth per line (media-audio queue) — TBD provider
- [ ] S3.2d  Parallel: subtitle gen per episode (fast LLM)
- [ ] S3.3a  FFmpeg stitch: `fluent-ffmpeg` clips + audio → episode MP4
- [ ] S3.3b  Auto-trigger stitch after all clips + audio complete
- [ ] S3.3c  Upload final MP4 → R2
- [ ] S3.4a  UI: `web/app/studio/production/[projectId]/episodes/[ep]/page.tsx` (Screen D)
  - [ ] ClipStatusTable: per-clip image/video/audio status
  - [ ] Live SSE updates per clip
  - [ ] Regen individual clip button
- [ ] S3.5a  UI: `web/app/studio/production/[projectId]/preview/[ep]/page.tsx` (Screen E)
  - [ ] 9:16 video player
  - [ ] Cost breakdown per episode
  - [ ] Approve → next episode / Regen weak clips / Publish now

---

## Sprint 4 — Cost Tracking + Publish
**Target:** cost visibility, TikTok/YouTube publish
**Depends on:** Sprint 3 partially done (can run parallel)
**Status:** ⏳

- [ ] S4.1a  `trackCost()` wrapper: all provider calls log to `cost_events`
- [ ] S4.1b  Budget cap enforcement: halt + operator alert if exceeded
- [ ] S4.1c  UI: cost meter in pipeline status page (Screen B)
- [ ] S4.2a  Apply for TikTok Creator API access (do now, approval takes time)
- [ ] S4.2b  TikTok publish adapter
- [ ] S4.2c  YouTube Shorts publish adapter
- [ ] S4.3a  Metrics polling cron (hourly 24h, daily after)
- [ ] S4.3b  Signal extraction → pgvector

---

## Pending Decisions (blocking)

- [ ] Voice synth provider (TBD) — blocks S3.2c
- [ ] Validate Seedance token cost per clip — blocks cost projection accuracy
- [ ] TikTok API approval — blocks S4.2b (apply now)

---

## Notes / Blockers

<!-- Add blockers, decisions, discoveries here as you go -->
- 2026-05-07: BytePlus model stack confirmed. Sprint 0 can start.
- Voice synth: BytePlus has no TTS in ModelArk console → external provider needed.
