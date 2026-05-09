# SnapDrama — Optimized Workflow Plan
# Status: Planning / Pre-implementation
# Last updated: 2026-05-07

---

## 1. Current vs Optimized — Side by Side

```
CURRENT (manual-heavy)              OPTIMIZED (automated)
────────────────────────            ──────────────────────
Brief (manual)                      Brief (manual) ← only manual entry
    ↓                                   ↓
Story Planning (AI)                 Story Planning (AI)
    ↓                                   ↓
Script Generation (AI)              Script Generation (AI)
    ↓                                   ↓
Critic/Optimizer (AI)               Critic/Optimizer (AI)
    ↓                                   ↓
[STORYBOARD — manual]          ✂️  CharRefPack Gen (AI, ONCE)
    ↓                                   ↓
[CharRefPack — manual]         ✂️  Scene Design → Prompt (AI, per scene)
    ↓                                   ↓
Image gen (manual per clip)         Image gen + Skin Enhance (MERGED, parallel)
    ↓                                   ↓
Skin enhance (manual)          ✂️  ┌─ Video gen ──┐
    ↓                              │  Voice synth  │ (PARALLEL)
Video gen (manual, per clip)       └─ Subtitle gen ┘
    ↓                                   ↓
Voice synth (semi-auto)             FFmpeg stitch (auto)
    ↓                                   ↓
Subtitle gen (semi-auto)            Final MP4 → R2
    ↓
FFmpeg stitch (manual)
    ↓
Final MP4

Steps removed:   2 manual steps (storyboard, skin enhance standalone)
Steps merged:    image gen + skin enhance → 1 call
Steps parallelized: video + voice + subtitle → concurrent
```

---

## 2. Optimized Pipeline Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│  OPERATOR BRIEF INPUT                                                   │
│  logline · genre · tone · episodes · format                             │
└──────────────────────┬──────────────────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  STAGE 1 — STORY PLANNING                                    [AI]       │
│  arcGenerator → beatPlanner → continuityChecker → critic → arcPatcher  │
│  Output: Bible (arc + 60 beat sheets + characters + locations)          │
└──────────────────────┬──────────────────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  STAGE 2 — SCRIPT GENERATION                                 [AI]       │
│  voiceProfiler → dialogueWriter → hookSpecialist → critic → patcher    │
│  Output: ScriptPackage (voice profiles + episode scripts)               │
└──────────────────────┬──────────────────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  STAGE 3 — CRITIC / OPTIMIZER                                [AI]       │
│  holisticCritic + retentionModeler → scoreAggregator → signalExtractor │
│  Output: CriticReport + dataset signals → pgvector                      │
└──────────┬───────────────────────────────────────────────────────────────┘
           │ readyForMedia = true
           ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  STAGE 4 — CHAR REF PACK GEN              [AI, ONCE per project]        │
│                                                                         │
│  Per character:                        Per location:                    │
│  portrait gen (Imagen4/Flux2)          ref image gen (Flux2)            │
│      ↓                                     ↓                           │
│  grid gen (Gemini multishot)           context angles (wide/med/detail) │
│      ↓                                     ↓                           │
│  face embedding                        appearance prompt locked          │
│      ↓                                                                  │
│  CharRefPack → R2 + DB                 LocationRefPack → R2 + DB        │
│                                                                         │
│  [OPERATOR REVIEW] → approve / regenerate individual refs               │
└──────────┬───────────────────────────────────────────────────────────────┘
           │ refs approved
           ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  STAGE 5 — MEDIA AGENTS                              [AI, per episode]  │
│                                                                         │
│  Beat sheet + Script + CharRefPacks                                     │
│      ↓                                                                  │
│  sceneDesigner → cinematic prompt per clip                              │
│    (camera · lighting · movement · costume lock · character ref)        │
│      ↓                                                                  │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │  [OPTIONAL] STORYBOARD PREVIEW GATE                              │  │
│  │  Auto-format scene prompts → storyboard prompt template          │  │
│  │  (refs: docs/storyboard_prompts/ + CHARACTER BIBLE)              │  │
│  │  → Operator reviews staging before committing to image gen       │  │
│  │  draft mode: SKIP · production mode: OPTIONAL (toggle per ep)    │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│      ↓ (approved or skipped)                                            │
│  Image gen (Seedream-4 t2i / SeedEdit-3 i2i) + costume lock inject     │
│      ↓ ─────────────────────────────────────────────────────────────┐  │
│  videoGen (Seedance-1.5-pro, ≤15s)   voiceSynth    subtitleGen      │  │
│  [parallel across clips]             [parallel]    [parallel]        │  │
│  └──────────────────────────────────────────────────────────────────┘  │
│      ↓ (all done)                                                       │
│  FFmpeg stitch → episode MP4                                            │
│      ↓                                                                  │
│  Upload → R2 + manifest.json                                            │
└──────────┬───────────────────────────────────────────────────────────────┘
           │
           ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  PUBLISH → TikTok / YouTube Shorts / Instagram Reels                   │
│  ANALYTICS POLL → engagement signals → RAG memory                      │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Low-Fidelity UI Wireframes

### Screen A — Brief Form (existing, minor updates)

```
┌──────────────────────────────────────────────────────────────────────┐
│  SnapDrama  ▸  New Project                            [👤 operator]  │
├──────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  ┌────────────────────────────────────────────────────────────┐     │
│  │ Logline                                              [AI ✨]│     │
│  │ ┌──────────────────────────────────────────────────────┐   │     │
│  │ │ Billionaire CEO secretly marries the maid he humil-  │   │     │
│  │ │ iated 5 years ago for revenge.                       │   │     │
│  │ └──────────────────────────────────────────────────────┘   │     │
│  │                                                            │     │
│  │ Genre [Romance ▾]  Tone [Dramatic ▾]  Audience [F 25-45▾] │     │
│  │ Episodes [60]  Length [90s]  Format [9:16]  Lang [EN/ID▾]  │     │
│  │                                                            │     │
│  │ Mode  ○ Draft (fast, cheap)  ● Production (full quality)   │     │
│  │ Budget cap  [ $500 ]                                       │     │
│  └────────────────────────────────────────────────────────────┘     │
│                                                                      │
│  [ Cancel ]                        [ Start Pipeline → ]              │
└──────────────────────────────────────────────────────────────────────┘
```

---

### Screen B — Pipeline Status (redesigned)

```
┌──────────────────────────────────────────────────────────────────────┐
│  Married to My Tormentor          ⏱ 00:14:22   💰 $12.40 / $500      │
├──────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  ●══════●══════●══════◉───────○                                      │
│  Story  Script  Critic  Media    Publish                             │
│                          ↑ running                                   │
│                                                                      │
│  ┌─ Current Stage: MEDIA AGENTS ─────────────────────────────────┐   │
│  │                                                               │   │
│  │  CharRefPack        ████████████████████ 100%  ✅ Lin,Ren,Mei │   │
│  │  Scene Design       ████████████████████ 100%  ✅ 9 clips/ep  │   │
│  │                                                               │   │
│  │  Ep 01  Image gen   ████████████░░░░░░░░  58%  ↻ clip 6/9    │   │
│  │         Video gen   ████░░░░░░░░░░░░░░░░  21%  ↻ clip 2/9    │   │
│  │         Voice       ████████░░░░░░░░░░░░  40%  ↻ parallel     │   │
│  │         Subtitle    ████████████████░░░░  81%  ↻ auto-gen     │   │
│  │                                                               │   │
│  │  Ep 02  Queued                                                │   │
│  │  Ep 03  Queued                                                │   │
│  │  ...                                                          │   │
│  └───────────────────────────────────────────────────────────────┘   │
│                                                                      │
│  [ ⏸ Pause ]  [ ⟳ Regen current ep ]  [ 📊 Cost detail ]            │
└──────────────────────────────────────────────────────────────────────┘
```

---

### Screen C — CharRefPack Review (NEW)

```
┌──────────────────────────────────────────────────────────────────────┐
│  ◀ Back   Character References — Married to My Tormentor             │
├──────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  ┌─── LIN ──────────────────────┐ ┌─── REN ──────────────────────┐  │
│  │  [portrait]  [grid 3×3]      │ │  [portrait]  [grid 3×3]      │  │
│  │                              │ │                              │  │
│  │  Age 24 · East Asian         │ │  Age 32 · East Asian · 185cm │  │
│  │  Sharp jawline · freckles    │ │  Cold expression · thin lips  │  │
│  │  Black hair shoulder-length  │ │  Charcoal shirt open collar  │  │
│  │                              │ │                              │  │
│  │  Voice: EL-voice-id-xxx      │ │  (no voice — not narrator)   │  │
│  │  Similarity score: 0.91 ✅   │ │  Similarity score: 0.88 ✅   │  │
│  │                              │ │                              │  │
│  │  [Approve] [Regen Portrait]  │ │  [Approve] [Regen Portrait]  │  │
│  │           [Regen Grid]       │ │           [Regen Grid]       │  │
│  └──────────────────────────────┘ └──────────────────────────────┘  │
│                                                                      │
│  ┌─── MEI ──────────────────────┐ ┌─── LOCATIONS ────────────────┐  │
│  │  [portrait]  [grid 3×3]      │ │  Penthouse  [ref] [wide]     │  │
│  │  ...                         │ │  Office     [ref] [wide]     │  │
│  │  [Approve] [Regen]           │ │  Manor      [ref] [wide]     │  │
│  └──────────────────────────────┘ └──────────────────────────────┘  │
│                                                                      │
│  [ Approve All & Start Media → ]        All approved: 3/3 chars ✅   │
└──────────────────────────────────────────────────────────────────────┘
```

---

### Screen D — Episode Clip Viewer (NEW)

```
┌──────────────────────────────────────────────────────────────────────┐
│  ◀ Back   Episode 1 — "Wedding Shock"          Status: ASSEMBLING    │
├──────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  Clip  │ Beat       │ Dur  │ Image      │ Video      │ Status        │
│  ──────┼────────────┼──────┼────────────┼────────────┼──────────     │
│  1     │ HOOK       │  8s  │ ✅ enhanced │ ✅ done    │ ready         │
│  2a    │ SETUP-A    │  9s  │ ✅ enhanced │ ✅ done    │ ready         │
│  2b    │ FLASHBACK  │  8s  │ ✅ enhanced │ ⟳ gen...   │ rendering     │
│  3a    │ RISE-entry │ 12s  │ ✅ enhanced │ ⏳ queued  │ waiting       │
│  3b    │ RISE-conf  │ 13s  │ ⟳ gen...   │ ─          │ image gen     │
│  4a    │ TURN-A     │ 12s  │ ⏳ queued  │ ─          │ waiting       │
│  4b    │ TURN-B     │ 13s  │ ⏳ queued  │ ─          │ waiting       │
│  5     │ PEAK       │ 10s  │ ⏳ queued  │ ─          │ waiting       │
│  6     │ CLIFF      │  5s  │ ⏳ queued  │ ─          │ waiting       │
│                                                                      │
│  Voice:    ████████░░░░  60%  |  Subtitle: ████████████░░  85%       │
│                                                                      │
│  [▶ Preview ready clips]  [⟳ Regen clip 2b]  [Skip → next ep]       │
└──────────────────────────────────────────────────────────────────────┘
```

---

### Screen E — Final Episode Preview (NEW)

```
┌──────────────────────────────────────────────────────────────────────┐
│  Episode 1 — "Wedding Shock"                          [✅ Assembled]  │
├──────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │                                                              │   │
│  │           [ ▶  PREVIEW  9:16  90s ]                         │   │
│  │                                                              │   │
│  │         (video player, vertical format)                     │   │
│  │                                                              │   │
│  └──────────────────────────────────────────────────────────────┘   │
│                                                                      │
│  Quality  ████████████░░  88   Retention curve  ▁▃▅▇▆▇▅▇▇▆▅▇▇▅       │
│                                                                      │
│  ┌─ Clip breakdown ──────────────────────┐  ┌─ Cost ─────────────┐  │
│  │ 1  HOOK      ✅ · 8s  · 0.89 face sim │  │ Image    $0.45     │  │
│  │ 2a SETUP     ✅ · 9s  · 0.91 face sim │  │ Video    $4.50     │  │
│  │ 2b FLASHBACK ✅ · 8s  · 0.87 (uniform)│  │ Voice    $0.60     │  │
│  │ ...                                   │  │ LLM      $0.20     │  │
│  └───────────────────────────────────────┘  │ Total    $5.75 ✅  │  │
│                                             └────────────────────┘  │
│                                                                      │
│  [ ⟳ Regen weak clips ]  [ Approve → Ep 2 ]  [ 📤 Publish Now ]     │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 4. Implementation Steps (Prioritized)

### Phase 1 — CharRefPack Automation (Week 1-2)

```
1.1  DB schema: character_ref_packs + location_ref_packs tables   ✅ done (Sprint 0)
1.2  Portrait gen: Seedream-4 t2i from appearancePrompt           🔄 S1.1a
     Worker job type "portrait-gen":
       loadCharacterRefPacks(projectId)
       → byteplusImageProvider.generateImage({ model: "seedream-4-0", size: "2K" })
       → download temp URL → upload R2 projects/{pid}/chars/{cid}/portrait_v{v}.jpg
       → savePortraitUrl() + insertCostEvent()
1.3  Grid gen: SeedEdit-3 i2i multishot (9 angles)                ⏳ S1.2a
1.4  Face embedding: similarity check between grid frames          ⏳ S1.2b
1.5  CharRefPack workflow: bible.characters → auto-gen all packs   ⏳ S1.3a
1.6  Screen C — CharRefPack Review UI (operator approval gate)     ⏳ S1.4a
```

#### Screen C — UI Implementation Plan (S1.4a)

**API routes** (`web/app/api/projects/[id]/`):
- `GET character-refs/route.ts` — SELECT * FROM character_ref_packs WHERE project_id = id
- `POST portrait-gen/route.ts` — enqueue `{ type: "portrait-gen", projectId: id, brief }`, return `{ jobId }`
- `GET jobs/[jobId]/status/route.ts` — BullMQ job.progress poll (already exists or reuse pipeline status route)

**Component tree** (`web/app/studio/production/[projectId]/refs/`):
```
page.tsx                           ← Server Component: fetch characterRefs
  CharRefPanel.tsx                 ← "Generate All" button + progress bar
    CharacterRefCard.tsx           ← per-character: portrait img/placeholder + prompts
      PortraitImage.tsx            ← Next.js Image with 2K aspect, fallback placeholder
      ApproveButton.tsx            ← PATCH approved=true
      RegenButton.tsx              ← POST portrait-gen for single char
    PortraitProgressBar.tsx        ← client component, polls job status 0–100%
```

**Card states:**
- No portrait → placeholder box + "Generate" button
- Generating → spinner overlay on placeholder, progress %
- Done, not approved → portrait shown, [Approve] [Regen] buttons
- Approved → portrait shown, green ✓ badge, [Regen] disabled (lock)

**"Generate All" flow:**
1. POST `/api/projects/[id]/portrait-gen` → jobId
2. `PortraitProgressBar` polls `/api/jobs/[jobId]/status` every 3s
3. On 100% → `router.refresh()` (Server Component re-fetches updated portraitUrls)

**File paths:**
- `web/app/studio/production/[projectId]/refs/page.tsx`
- `web/components/studio/char-ref-panel.tsx`
- `web/components/studio/character-ref-card.tsx`
- `web/components/studio/portrait-progress-bar.tsx`
- `web/app/api/projects/[id]/character-refs/route.ts`
- `web/app/api/projects/[id]/portrait-gen/route.ts`

### Phase 2 — Scene Design Agent → Storyboard Gate → Image Gen (Week 2-3)

```
2.1  Scene segmenter: beat → N clips with duration targets (≤15s each)
2.2  sceneDesigner agent: per clip → cinematic prompt (camera + lighting + movement)
     - inject [COSTUME] lock from CharRefPack.appearancePrompt
     - inject camera movement vocabulary (dolly in, handheld, orbit, etc.)
     - inject [CHARACTER BIBLE] header from CharRefPack
2.3  [OPTIONAL GATE] storyboard prompt formatter:
     - scene design output → storyboard-ready prompt (CHARACTER BIBLE + 9 panels + COSTUME tags)
     - format follows docs/storyboard_prompts/ template
     - expose in UI as "Preview Storyboard" toggle per episode
     - skip by default (draft mode), available in production mode
2.4  Image gen adapter: SeedEdit-3 i2i (char ref) or Seedream-4 t2i (no ref)
     - costume lock injected in every prompt
     - CharRefPack.referenceImage as `image` param for SeedEdit
2.5  Schema: add clips[] to SceneSchema with
     {id, startSec, endSec, cameraMove, transitionType, costumeLock, shotType}
```

### Phase 3 — Parallel Media Gen (Week 3-4)

```
3.1  Split BullMQ queue: media-image / media-video / media-audio (separate concurrency)
3.2  Parallel dispatch: after all images done → fan-out [video, voice, subtitle] concurrently
3.3  Video gen adapter: Kling3 (drama) + Seedance2 (action) selector based on scene.actionScore
3.4  Auto-stitch: fluent-ffmpeg job after all clips + audio ready
3.5  Screen D (Clip Viewer UI) — live status per clip
3.6  Screen E (Episode Preview UI) — preview + approval + publish
```

### Phase 4 — Publish & Analytics Loop (Week 4-5)

```
4.1  TikTok + YouTube Shorts publish adapters
4.2  Metrics polling cron (hourly for 24h, daily after)
4.3  Signal extraction → pgvector (winning hooks, tropes)
4.4  RAG lookup in hookSpecialist + dialogueWriter agents
```

### Phase LC — Language & Cultural Localization (cross-cutting, any phase)

**Principle:** `brief.language` is a first-class citizen injected into EVERY agent prompt
as explicit behavioral instruction, not just metadata.

```
LC.1  Language context block injected to arcGeneratorAgent + beatPlannerAgent:
      "Language: [EN/ID]
       → Character names MUST be culturally appropriate for [language]
       → ALL locations MUST be in [region]
       → Cultural hooks: [genre]-specific execution per [language]"

      language="id" execution map:
      - Names: Rina, Dewi, Arif, Budi, Sinta, Rendra
      - Locations: Jakarta CBD, Bali resort, Jogja traditional, Surabaya port
      - Hooks: class mobility, boss/maid, corrupt elite, family honor
      - Tone: sinetron-drama — emotional confrontation, public humiliation beats

      language="en" execution map:
      - Names: Emma, James, Sofia, Ryan, Claire, Marcus
      - Locations: Manhattan, Beverly Hills, London, Singapore
      - Hooks: corporate betrayal, inheritance, secret identity, revenge career

LC.2  dialogueWriterAgent: ALL dialogue enforced in brief.language
      + optional dialogueStyle: "pure" | "code-switching"
      code-switching example (id): "Seriously, Ren? Lo pikir gue nggak tau?"

LC.3  Cultural genre variant: genre + language → execution template
      "revenge" + "id" → boss/maid class-gap, social status reversal
      "revenge" + "en" → corporate thriller, boardroom power play

LC.4  Location specificity per language+genre injected as setting palette:
      "id" + "romance" → rooftop Jakarta CBD, luxe villa Ubud, Seminyak beach club
      "id" + "revenge" → corporate tower Sudirman, traditional Javanese household

LC.5  Auto-detect logline language → auto-suggest brief.language in UI

LC.6  subtitleLanguage field (separate from language):
      dialogue="id", subtitle="en" → international export
      Both stored in clips.srtContent variants
```

---

## 5. Clip Duration Allocation (per episode 90s)

```
Beat type       Clips   Duration each   Total
────────────    ─────   ─────────────   ──────
HOOK            1       8s              8s
SETUP           2       8-9s            17s
RISE            2       12-13s          25s
TURN            2       12-13s          25s
PEAK            1       10s             10s
CLIFFHANGER     1       5s              5s
────────────────────────────────────────────
TOTAL           9       avg ~10s        90s
```

Video gen calls per episode (Seedance 1.5-pro, no audio, est. 15-20K tokens/clip):
**9 clips × ~$0.024 = ~$0.22/episode**
Full 60-episode series: **9 clips × 60 ep × ~$0.024 = ~$13 video gen only**

Image gen per episode (mix t2i + i2i):
**~3 Seedream t2i ($0.03) + ~6 SeedEdit i2i ($0.02) = $0.21/episode**
Full 60 episodes: **~$12.60 image gen**

⚠️ Token count per video clip needs validation via actual test call.

---

## 6. Confirmed Provider Stack (BytePlus Ark — single platform)

Base URL: `https://ark.ap-southeast.bytepluses.com/api/v3`
Auth: `Authorization: Bearer $ARK_API_KEY`

| Role | Model ID | Endpoint path | Pricing |
|------|----------|---------------|---------|
| LLM | `seed-2-0-pro-260328` | `POST /chat/completions` | $0.0011/$0.0044 per K tokens |
| Image t2i | `seedream-4-0-250828` | `POST /images/generations` | $0.030/piece |
| Image i2i | `seededit-3-0-i2i-250628` | `POST /images/generations` | $0.020/piece |
| Video | `seedance-1-5-pro-251215` | `POST /contents/generations/tasks` (async) | $0.0012/K tokens (no audio) |
| Voice | TBD | TBD | TBD |

### Image gen request pattern

```json
// T2I (portrait gen — no prior ref)
{ "model": "seedream-4-0-250828", "prompt": "...", "size": "2K", "response_format": "url" }

// I2I (scene gen with char ref)
{ "model": "seededit-3-0-i2i-250628", "prompt": "...", "image": "<charRefPack.portrait.url>",
  "size": "adaptive", "guidance_scale": 5.5, "response_format": "url" }
```

### Video gen request pattern (async)

```json
POST /contents/generations/tasks
{
  "model": "seedance-1-5-pro-251215",
  "content": [
    { "type": "text", "text": "<motion prompt> --duration 5 --camerafixed false" },
    { "type": "image_url", "image_url": { "url": "<scene image URL>" } }
  ]
}
// Returns { task_id }
// Poll: GET /contents/generations/tasks/{task_id} until status = "succeeded"
```

### Scene type → image model selector

```typescript
function selectImageModel(scene: Scene): 'seedream-4-0' | 'seededit-3-0-i2i' {
  // Use i2i if CharRefPack portrait exists (better consistency, cheaper)
  if (scene.hasCharacterRef && scene.charRefPack?.referenceImage) return 'seededit-3-0-i2i'
  return 'seedream-4-0'  // t2i fallback for locations, no char
}
```

---

## 7. Open Questions (decide before Phase 2)

| Question | Options | Status |
|----------|---------|--------|
| Storyboard: keep as optional human gate? | ✅ DECIDED: optional gate, skip in draft, toggle in production | ✅ resolved |
| Skin enhance: needed separate step? | SeedEdit i2i can replace Magnific | ⏳ test SeedEdit quality |
| Face embedding: open source vs API | face-api.js (free) vs AWS Rekognition | ⏳ decide Week 1 |
| Grid gen for CharRefPack | SeedEdit i2i multi-angle vs Gemini multishot | ⏳ test Week 1 |
| Voice synth provider | ElevenLabs / OpenAI TTS / Google TTS | ❌ TBD |
| Publish: TikTok API access | Apply for creator API now | ⏳ apply Week 1 |
| Seedance token cost per clip | Test actual call to measure K tokens per clip | ⏳ validate before cost projection |
