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

### S0.5 — UI Bug Fixes
- [x] S0.5a  `worker/src/queues.ts`: `bible?: { arc? }` added to `PipelineJobResult`
- [x] S0.5b  `pipeline.job.ts`: all stages return `bible.arc` in result — fixes LIVE PREVIEW
- [x] S0.5c  `web/app/studio/review/page.tsx`: shows actual arc data (title, theme, hook, twist)
             + "Run Critic" and "Continue to Media" buttons with projectId passed for resume

---

## Sprint 1 — CharRefPack Automation
**Target:** auto-gen character + location refs, operator review UI
**Depends on:** Sprint 0 complete
**Status:** ⏳

- [ ] S1.1a  Portrait gen: Seedream-4 t2i call from `appearancePrompt`
- [ ] S1.1b  Portrait → upload to R2 + save to `character_ref_packs` DB
- [ ] S1.2a  Reference grid gen: SeedEdit-3 i2i multishot (9 angles)
- [ ] S1.2b  Grid extract: individual frame URLs stored
- [ ] S1.3a  `charRefPackWorkflow`: Bible.characters → auto-gen all packs
- [ ] S1.3b  `locationRefPackWorkflow`: Bible.locations → location refs
- [ ] S1.3c  Trigger: after `criticOptimizerWorkflow` stage complete
- [ ] S1.4a  UI: `web/app/studio/production/[projectId]/refs/page.tsx` (Screen C)
  - [ ] CharRefCard component: portrait + grid + approve/regen buttons
  - [ ] "Approve All & Start Media" button
  - [ ] Regen individual portrait / grid

---

## Sprint 2 — Scene Design + Storyboard Gate + Image Gen
**Target:** automated cinematic prompts, optional storyboard preview, image gen
**Depends on:** Sprint 1 complete
**Status:** ⏳

- [ ] S2.1a  Scene segmenter: beat → clips[] (max 15s, target durations)
- [ ] S2.1b  `clips[]` added to SceneSchema (`mastra/schemas.ts`)
  - Fields: `{id, startSec, endSec, shotType, actionScore, cameraMove, transitionType, costumeLock}`
- [ ] S2.2a  `sceneDesigner` agent update: inject [COSTUME] + [CHARACTER BIBLE] from CharRefPack
- [ ] S2.2b  Prompt: `mastra/prompts/media/scene-designer/v2.md` (camera vocab + costume lock)
- [ ] S2.3a  Storyboard formatter: scene design → storyboard prompt template
- [ ] S2.3b  CHARACTER BIBLE auto-inject from CharRefPack.appearancePrompt
- [ ] S2.3c  UI: "Preview Storyboard" toggle per episode (production mode only)
- [ ] S2.4a  Image gen: `selectImageModel()` selector (SeedEdit i2i vs Seedream t2i)
- [ ] S2.4b  Image gen job: CharRefPack.portrait → `image` param for SeedEdit i2i
- [ ] S2.4c  Image gen job: costume lock injected in every prompt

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
