# Media Pipeline Workflow — `case "media"`

**File:** `worker/src/jobs/pipeline.job.ts` lines 230–282

---

## Step Sequence

| Progress | Function | What happens |
|----------|----------|-------------|
| 5% | `getBible(brief, projectId)` | Loads arc + beat sheets from DB if cached, else runs `runStoryPlanning(brief)` (LLM) |
| 20% | `getScriptPackage(bible, projectId)` | Loads scripts + voice profiles from DB if cached, else runs `runScriptGeneration(bible)` (LLM) |
| 40% | `getCriticReport(bible, scriptPackage, projectId)` | Loads critic report from DB if cached, else runs `runCriticOptimizer` (LLM) |
| — | `upsertCharacterRefPacks(projectId, bible.arc.characters)` | Seeds `character_ref_packs` rows from arc characters (name, role, age, traits → `appearancePrompt`). Idempotent — skips existing rows. **No image call.** |
| — | `beatSheetsToClips(bible.beatSheets)` → `upsertClips(...)` | Seeds `clips` rows with timing data (`startSec`, `endSec`, `beatLabel`) for each beat. Idempotent. |
| 60% | `loadCharacterRefPacks(projectId)` | Reads freshly seeded char ref rows back. `portraitUrl = null` on first run. Passed to image gen for `appearancePrompt`. If user had run portrait-gen separately, `portraitUrl` is non-null → enables I2I. |
| 60% | `loadClipImages(projectId)` | Returns `{ "ep{N}_{idx}": url }` map of already-generated clip images for resume support — image gen skips these. |
| 60%→100% | `runMediaAgents(report, projectId, charRefPacks, existingImages)` | **Actual image model calls here.** One image per beat clip. Uses `appearancePrompt` for T2I (new project) or `portraitUrl` for I2I (face-locked, if portrait already approved). |
| — | `saveClipImages(projectId, media.episodeImages)` | Writes generated image URLs back to `clips` table. |
| 100% | `saveProjectStage(projectId, { status: "media_done" })` | Marks project complete in DB. **Source of truth** — survives worker crash. |

---

## Key Design Decisions

### Resume-ability
Every `get*` function checks DB before calling LLM. Worker crash → restart picks up from last saved stage, not a full re-run.

```
getBible()          → checks DB for arc + beatSheets
getScriptPackage()  → checks DB for scripts + voiceProfiles
getCriticReport()   → checks DB for criticReport
```

### `charRefPacks` dual purpose

| Scenario | `portraitUrl` | Image gen behavior |
|----------|---------------|-------------------|
| New project (first run) | `null` | T2I using `appearancePrompt` — consistent description across scenes |
| Returning project (portraits approved) | non-null | I2I using `portraitUrl` — face-locked generation |

`upsertCharacterRefPacks` runs **before** `loadCharacterRefPacks` so characters always have appearance data even on a fresh run.

### DB as source of truth
`media_done` status written to DB before BullMQ job completes. If worker dies between `saveProjectStage` and `job.return()`, the fallback poll in `useJobStream` detects DB completion and auto-resolves the generating UI within 60 seconds.

---

## Data Flow Diagram

```
brief (from job.data)
  │
  ├─ getBible()             → Bible { arc, beatSheets, finalScore }
  │     └─ DB cache check: arc + beatSheets → skip LLM if found
  │
  ├─ getScriptPackage()     → ScriptPackage { scripts, charVoiceProfiles }
  │     └─ DB cache check: scripts + voiceProfiles → skip LLM if found
  │
  ├─ getCriticReport()      → CriticReport { qualityScore, readyForMedia }
  │     └─ DB cache check: criticReport → skip LLM if found
  │
  ├─ upsertCharacterRefPacks()  → character_ref_packs rows (name → appearancePrompt)
  ├─ upsertClips()              → clips rows (beat timing data)
  │
  ├─ loadCharacterRefPacks()    → [{ characterId, appearancePrompt, portraitUrl? }]
  ├─ loadClipImages()           → { "ep1_0": url, ... }  (existing, skip these)
  │
  └─ runMediaAgents()       → MediaPackage { episodeImages[], manifest }
        │
        └─ per beat clip:
              if portraitUrl → I2I (face-locked)
              else           → T2I (prompt-only)
```
