# 02 — Consistency Systems

## The Consistency Problem

A 60-episode series fails the moment any of these drift:

| Drift type | Consequence | Detection difficulty |
|------------|-------------|---------------------|
| Character appearance | "Is that the same person?" | Trivial — viewer sees instantly |
| Character voice | "Why does she sound different?" | Trivial |
| Location | "Wait, the cafe looks completely different" | Easy |
| Lighting / color grade | "Feels like a different show" | Subtle but cumulative |
| Tone / pacing | "Episode 7 feels off" | Hard — only seen in retention drop |
| Plot continuity | "She died in ep 3?" | Trivial when noticed, hard when missed |

Inconsistency = retention killer = revenue killer.

---

## Three-Layer Consistency Strategy

```
Layer 1: REFERENCE LOCKS         (immutable, generated once per project)
Layer 2: SEMANTIC MEMORY         (RAG against past episodes)
Layer 3: CRITIC GATES            (regression checks before next stage)
```

---

## Layer 1: Reference Locks

Generate canonical references **once**, reuse for entire series. If a reference must change (e.g., character haircut episode arc), versioned with explicit lock break.

### Character Reference Pack

For each character in `Bible.arc.characters[]`:

```typescript
type CharacterRefPack = {
  characterId: string
  version: number  // bumped only on intentional design change

  // Visual locks
  referenceImage: { url, hash, prompt, seed }  // canonical portrait
  referenceGrid: { url, hash }                  // 9-frame consistency grid (see below)
  faceDescriptor: number[]                      // optional face embedding for similarity check
  appearancePrompt: string                      // structured: "5'8 caucasian woman, auburn hair shoulder length, hazel eyes, freckles across nose, wears denim jacket"

  // Voice locks
  voiceProfile: {
    providerVoiceId: string  // ElevenLabs voice ID
    pitch, rate, style       // synthesis params
  }
  speechPatterns: string[]   // "uses 'mate' as filler", "rarely contractions"

  // Behavioral locks
  personalityTags: string[]  // for dialogue prompts
  emotionalRange: string     // "stoic baseline, explosive anger trigger: betrayal"
}
```

### Location Reference Pack

```typescript
type LocationRefPack = {
  locationId: string
  version: number
  referenceImage: { url, hash, prompt, seed }
  contextImages: { url, hash, angle: 'wide' | 'medium' | 'detail' }[]
  appearancePrompt: string  // "small Italian café, wooden tables, warm tungsten lighting, espresso machine front-left"
  lightingProfile: string   // "golden hour, west window, soft shadows"
  colorGrade: string        // "warm desaturated, ~3200K"
}
```

### Storage

```
R2 path: refs/{projectId}/characters/{characterId}/v{version}/{portrait,grid,thumbnail}.{png,webp}
R2 path: refs/{projectId}/locations/{locationId}/v{version}/{ref,wide,medium,detail}.{png,webp}

DB: ref_packs table (see 08_storage_schema.md)
```

---

## Grid Prompting — The Critical Step

Single reference image → 9-frame grid showing same character/location from different angles, expressions, and shot types. **This is the consistency lock that survives downstream image-to-video.**

### Process

```
1. Generate canonical portrait (Midjourney v8 / Imagen4) — high aesthetic
2. Pass portrait to Gemini / Nano Banana with grid prompt
3. Output: 3x3 grid PNG (9 frames, same character, varied angles/expressions)
4. Validate: face embedding similarity across all 9 frames > 0.85
5. Persist as referenceGrid in CharacterRefPack
```

### Grid Prompt Template

```
"Generate a 3x3 grid showing the same character in 9 different shots:

Row 1 (wide shots):
  - top-left: full body wide, neutral expression, facing camera
  - top-center: 3/4 body, walking forward, determined
  - top-right: full body, side profile, looking right

Row 2 (medium shots):
  - middle-left: medium shot, smiling, looking down-right
  - middle-center: medium shot, dialogue speaking, animated
  - middle-right: medium shot, listening intently, slight head tilt

Row 3 (close-ups):
  - bottom-left: close-up face, eyes, soft expression
  - bottom-right: close-up face, anger, jaw set
  - bottom-center: close-up profile, looking up

CRITICAL: maintain consistent character appearance, lighting, color grade across all 9 frames.
Reference: [upload canonical portrait]
"
```

### Frame Extraction

```typescript
// At video gen time, pick the right frame for the scene
function selectReferenceFrame(scene: Scene, charRefPack: CharacterRefPack) {
  const shotType = scene.shotType  // 'wide' | 'medium' | 'close-up'
  const expression = scene.expression // 'neutral' | 'determined' | ...
  return matchGridFrame(charRefPack.referenceGrid, shotType, expression)
}
```

---

## Layer 2: Semantic Memory (RAG)

For multi-episode continuity, the model must "remember" what already happened. Achieved via pgvector RAG over past episode summaries.

### What Gets Indexed

| Source | Embedding | Purpose |
|--------|-----------|---------|
| Episode beat sheets | per-beat | "Did character X already do Y?" |
| Character dialogue | per-line, top-K | Voice consistency check |
| Critic-flagged tropes | per-trope | Avoid repetition |
| Winning hooks | per-hook | Pattern reuse for new episodes |
| Location-specific events | per-event | Continuity in recurring spaces |

### Memory Tool Contract

```typescript
type MemoryQuery = {
  type: 'character-history' | 'location-events' | 'hooks-used' | 'tropes-used'
  scope: { projectId: string, upToEpisode?: number }
  query: string  // natural language
  topK: number
}

type MemoryResult = {
  matches: { content: string, sourceRef: string, similarity: number }[]
  summary: string  // LLM-condensed summary of matches
}

// Used by:
// - dialogueWriterAgent: "What's character X's history with Y?"
// - hookSpecialistAgent: "What hooks have been used? Don't repeat."
// - continuityCheckerAgent: "Does this beat contradict prior episode?"
```

### Index Maintenance

```
After each episode passes critic gate:
  1. Generate per-character episode summary (LLM, fast model)
  2. Generate beat embeddings
  3. Insert into pgvector with metadata (episodeNum, characterId, etc.)
  4. Mark indexed=true on episode record
```

---

## Layer 3: Critic Gates (Regression Checks)

Before each stage advances, run regression checks against locks.

### Visual Regression (Image Stage)

```typescript
async function checkVisualConsistency(generatedImage, referenceGrid) {
  const genFace = await extractFaceEmbedding(generatedImage)
  const refFaces = await extractFaceEmbeddings(referenceGrid)
  const similarity = cosineSimilarity(genFace, mean(refFaces))

  if (similarity < 0.80) {
    return { pass: false, reason: 'face-drift', similarity }
  }
  return { pass: true, similarity }
}
```

**Action on fail:** retry with stronger reference weight, then escalate to operator.

### Voice Regression (Audio Stage)

```typescript
// Cheaper proxy: check synthesis params unchanged + provider voice ID match
function checkVoiceConsistency(audioJob, charRefPack) {
  return audioJob.voiceId === charRefPack.voiceProfile.providerVoiceId
    && audioJob.pitch === charRefPack.voiceProfile.pitch
    && audioJob.rate === charRefPack.voiceProfile.rate
}
```

### Plot Continuity (Script Stage)

```typescript
// Run continuityCheckerAgent with RAG context
async function checkPlotContinuity(newScript, projectId) {
  const memory = await memoryLookup({
    type: 'character-history',
    scope: { projectId, upToEpisode: newScript.episodeNum - 1 },
    query: extractCharacterEvents(newScript),
    topK: 20
  })
  return continuityCheckerAgent.run({ newScript, memory })
}
```

---

## Lock Break Protocol

When a reference must intentionally change (e.g., character undergoes makeover in episode 30):

```typescript
type LockBreak = {
  characterId: string
  fromVersion: number
  toVersion: number
  effectiveEpisode: number
  reason: string
  approvedBy: 'operator' | 'auto'  // auto only for non-visible attrs
}

// Stored in lock_breaks table
// Pipeline reads correct version based on episode
function getCurrentRef(characterId: string, episodeNum: number) {
  const breaks = await getLockBreaks(characterId)
  const activeBreak = breaks.findLast(b => b.effectiveEpisode <= episodeNum)
  return getRefPack(characterId, activeBreak?.toVersion ?? 1)
}
```

---

## Failure Modes

| Symptom | Likely cause | Remediation |
|---------|--------------|-------------|
| Character "morphs" between scenes | Reference grid not used in image gen | Verify `selectReferenceFrame` called |
| Character looks slightly off | Face similarity 0.7-0.8 zone | Regenerate with stronger reference weight |
| Voice drift | Wrong voice ID in cache | Invalidate audio cache for character |
| Plot contradiction | Memory index stale | Reindex after pipeline run |
| Color grade shift | Lighting profile not in scene prompt | Inject `LocationRefPack.lightingProfile` |

---

## Backlog

- [ ] Schema: `character_ref_packs`, `location_ref_packs`, `lock_breaks` tables
- [ ] Implement `generateCharacterGrid` workflow (one-shot per char)
- [ ] Wire face embedding service (open-source: face-api.js, or commercial)
- [ ] Implement `memoryLookupTool` against pgvector
- [ ] Add `referenceFrame` selection to scene designer agent
- [ ] Add visual regression check between image gen and video gen
- [ ] Build operator UI for ref pack review + lock break approval
- [ ] Add `effectiveEpisodeRange` to ref packs for temporal versioning
