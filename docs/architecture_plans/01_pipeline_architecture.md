# 01 — Pipeline Architecture

## Pipeline Topology

Sequential 4-stage pipeline. Each stage has strict input/output contracts (Zod schemas). Stages communicate via persisted artifacts in Postgres + asset references in MinIO/R2.

```
Brief → [STORY] → Bible → [SCRIPT] → ScriptPackage → [CRITIC] → CriticReport → [MEDIA] → MediaPackage
   │       │                  │                          │                          │
   │       ▼                  ▼                          ▼                          ▼
   │   bibles                scripts                  critiques               media_assets
   │   (table)               (table)                  (table)                 (table + R2)
   │
   ▼
projects (root entity, FK target for all stages)
```

---

## Stage Contracts

### Stage 1: Story Planning

```typescript
input: BriefSchema {
  logline: string
  genre: string
  tone: string
  episodeCount: number
  format: '9:16' | '16:9'
  targetAudience?: string
  references?: string[]  // existing show IDs for tone matching
}

output: BibleSchema {
  arc: { title, premise, themes[], threeAct, characters[], locations[] }
  beatSheets: BeatSheet[]  // one per episode
  qualityScore: { hook, pacing, character, retention, total }
  promptFingerprint: string  // SHA256 of agent versions + input
}

agents: arcGenerator → beatPlanner → continuityChecker → criticPlanner → arcPatcher (loop until score >= threshold)
```

**Failure mode:** loop limit (3) → return best score + flag for operator review.

---

### Stage 2: Script Generation

```typescript
input: BibleSchema (Stage 1 output, hash-validated)

output: ScriptPackageSchema {
  charVoiceProfiles: VoiceProfile[]  // one per character
  scripts: EpisodeScript[]  // one per episode, contains scenes[] with dialogue[]
  batchScore: { quality, consistency, hookStrength }
  promptFingerprint: string
}

agents: voiceProfiler → dialogueWriter → hookSpecialist → scriptCritic → dialoguePatcher → voiceConsistency
```

**Parallelism:** episodes can run concurrently after voice profiles set. Batch limit = 5 episodes parallel (rate-limit safety).

---

### Stage 3: Critic / Optimizer

```typescript
input: { bible: Bible, scriptPackage: ScriptPackage }

output: CriticReportSchema {
  qualityScore: { holistic, retention, hook, pacing }
  retentionCurve: number[]  // per-second predicted retention 0-1
  datasetSignals: { tropes[], hooks[], voicePatterns[] }  // for RAG memory
  flags: { skipMedia: boolean, regenScripts: ScriptId[] }
  readyForMedia: boolean
}

agents: holisticCritic + retentionModeler (parallel) → scoreAggregator → arcOptimizer + dialogueOptimizer (if flagged) → datasetSignalExtractor
```

**Side effect:** writes signals to pgvector for future RAG (`memoryLookupTool`).

---

### Stage 4: Media Agents

```typescript
input: { bible: Bible, scriptPackage: ScriptPackage, criticReport: CriticReport }

output: MediaPackageSchema {
  episodeAssets: EpisodeAssets[] {
    episodeId, sceneAssets[] {
      sceneId, characterRefs[], locationRef, image{url, hash},
      audio{url, durationMs}, video{url, durationMs}, subtitles{vtt, srt}
    }
  }
  manifest: { url: string }  // R2 manifest.json
  promptFingerprint: string
}

agents: sceneDesigner → imageGenerator → voiceSynth → subtitleGenerator → videoAssembler → manifestBuilder
```

**Parallelism:** scenes within episode = parallel. Episodes = serial (memory cap on browser-image jobs).

---

## Queue Topology (BullMQ)

```typescript
// worker/src/queues.ts (current single queue → split)

queues: {
  'pipeline-orchestrator': // top-level job dispatch
    - full
    - story
    - script
    - critic
    - media
    - inject-arc / inject-beats / inject-voices / inject-scripts
    - save-manual

  'media-image':  // image gen, fan-out per scene
    - generate-scene-image
    - upscale-image
    - skin-enhance

  'media-video':  // video gen, slow & expensive
    - generate-video
    - retry-failed-video

  'media-audio':  // voice synth, parallel-safe
    - synthesize-voice
    - generate-subtitle

  'browser-automation':  // Playwright jobs (if still used)
    - browser-image-gen
}
```

**Rationale:** separate queues = separate concurrency limits, separate retry semantics, separate worker pools. Image queue can run 10 parallel; video queue 2 parallel (cost cap).

---

## Resumability

Pipeline must be **resumable from any stage** without re-running prior stages.

```typescript
// Job payload includes stage state pointer
type PipelineJob = {
  projectId: string
  stage: 'story' | 'script' | 'critic' | 'media'
  resumeFrom?: { bibleId?, scriptPackageId?, criticReportId? }
  options: {
    mode: 'draft' | 'production'
    forceRegen: ('story' | 'script' | 'critic' | 'media')[]
    budgetCapUsd?: number
  }
}
```

**Implementation:** worker checks for `resumeFrom.bibleId`, loads Bible from DB if present, skips story stage. Same for downstream.

---

## Manual Override Path

Operator can inject arbitrary state at any boundary:

```
POST /api/pipeline/inject-arc       → upserts into bibles.arc
POST /api/pipeline/inject-beats     → upserts bibles.beatSheets
POST /api/pipeline/inject-scripts   → upserts scripts
POST /api/pipeline/inject-voices    → upserts voice profiles
POST /api/pipeline/start            → triggers next stage from current state
```

Critic stage runs against the manual content same as AI-generated. **No bypass on critic** — quality gate uniform.

---

## Pipeline Flow Diagram

```
              ┌────────┐
              │ Brief  │
              └───┬────┘
                  │
             POST /api/pipeline/start
                  │
                  ▼
           ┌──────────────┐
           │ BullMQ Job   │ (pipeline-orchestrator queue)
           │  type: full  │
           └──────┬───────┘
                  │
        ┌─────────▼─────────┐
        │  worker dispatch  │
        └─────────┬─────────┘
                  │
   ┌──────────────┼──────────────────────────────────────┐
   │              │              │              │        │
   ▼              ▼              ▼              ▼        ▼
[story]      [script]       [critic]       [media]  [persist]
runStory   runScript     runCritic      runMedia    DB write
  │              │              │              │        │
  ▼              ▼              ▼              ▼        │
bibles.    scripts.       critiques.    media_assets.   │
insert     insert         insert        insert + R2     │
                                                        │
              ┌──────────────────────────────────────────┘
              ▼
       projects.update (status, finalManifestUrl)
              │
              ▼
       SSE event → operator UI
```

---

## Mode Switching

```typescript
type PipelineMode = 'draft' | 'production'

draft: {
  llm: fastModel,           // cheap (e.g. ByteSeed 2 Lite)
  imageProvider: 'flux2',   // cheap
  videoProvider: 'pixverse', // cheap, lower quality
  criticLoops: 1,            // single pass, no rewrites
  episodeCount: 1            // override brief, generate just first episode
}

production: {
  llm: scoringModel,         // expensive (e.g. Claude Opus / Seed 2 Pro)
  imageProvider: 'imagen4',  // high quality
  videoProvider: 'kling3',   // expensive, best quality
  criticLoops: 3,            // full rewrites until score threshold
  episodeCount: brief.episodeCount  // full series
}
```

Operator picks mode in UI. **Default: draft.** Production mode requires explicit confirmation + budget cap entry.

---

## Backlog

- [ ] Split single queue into 4 (orchestrator/image/video/audio)
- [ ] Add `resumeFrom` to job payload + worker dispatch logic
- [ ] Build mode selector UI on brief form
- [ ] Implement budget cap halt logic in pipeline orchestrator
- [ ] Per-stage SSE events for UI live-trace (currently only final status)
- [ ] Stage-level idempotency keys (input fingerprint = stage skip if cache hit)
- [ ] Migrate single `projects` JSONB → normalized tables (see [08_storage_schema.md](08_storage_schema.md))
