# AI Video Realism Pipeline — SnapDrama

> **Living document.** Update as tools, models, and techniques evolve.
> Source: ["The AI Video Process That Makes Everything Look Real"](https://www.youtube.com/watch?v=Y7W1UhMMmog&t=318s)
> Last updated: 2026-05-06

---

## Core Principle

**Image-to-Video, not Text-to-Video.** Generate reference image first → enhance → animate. Eliminates randomness, controls first/last frame, guarantees consistency.

---

## 5-Step Realism Workflow

### Step 1 — Meta Prompting (Scene Design)

Use LLM to convert simple scene idea → full cinematic prompt with photographer vocabulary.

**Prompt must include:**
- Camera type (ARRI Alexa, Sony Venice, etc.)
- Lens (35mm anamorphic, 85mm prime, etc.)
- Composition (rule of thirds, Dutch angle, etc.)
- Lighting (golden hour, practical lights, motivated shadows)
- Color grade direction (desaturated, warm tungsten, cold blue)
- Texture/atmosphere (smoke, rain, bokeh depth)

**SnapDrama integration point:** Scene Design Agent in `mediaAgentsWorkflow`
**Status:** ⚠️ Gap — current prompts lack photographer vocabulary layer

---

### Step 2 — Image Generation (Midjourney / Flux)

Generate cinematic still from meta prompt. Quality here determines quality ceiling of final video.

**Key flags:**
- `--r 4` in Midjourney = 16 images per prompt (rapid iteration)
- Prefer aesthetic + cinematic over pure realism at this stage
- Realism enhanced in Step 3

**SnapDrama integration point:** Image gen agent (Flux2 / Imagen4)
**Status:** ✅ In pipeline

---

### Step 3 — Character Grid Prompting (Consistency Lock)

**Most critical step for multi-episode series.**

Take one reference image → generate 3×3 grid of 9 consistent frames:
- Different angles (wide, medium, close-up)
- Different expressions
- Different shot types (OTS, profile, POV)
- Consistent: character appearance, lighting direction, color grade, location

Tools: Gemini / Nano Banana (multishot grid mode)

Export individual frames: `export top-left frame`, `export middle-row right CU`
Download at 2K upscaled.

**SnapDrama integration point:** NEW step — between `scriptGenerationWorkflow` and `mediaAgentsWorkflow`
**Status:** ❌ Missing — **highest priority gap for 60-episode consistency**

---

### Step 4 — Skin Enhancement (Post-Processing)

Remove "airbrushed doll" AI tell. Add pores, fine hairs, micro-imperfections.

**Settings (Magnific):**
- Skin Enhancer v1
- Creative mode
- Sharpness: 0%
- Grain: 2%

**Alternatives:**
- Higgsfield AI skin enhancer (soft / realistic / imperfect modes)
- Pixazo API if skin enhancement endpoint available

**Caveat:** Can remove intentional face effects (war paint, blood splatter) — apply after FX compositing or re-add manually.

**SnapDrama integration point:** Post-process step after image gen, before video gen
**Status:** ❌ Missing

---

### Step 5 — Image-to-Video with Camera Movement Spec

Animate reference image using video model. Specify exact camera movement — undefined movement = floating AI camera = instant fake tell.

**Camera movement vocabulary:**
| Term | Description |
|------|-------------|
| `dolly in` | Smooth push toward subject |
| `dolly out` | Pull back from subject |
| `handheld` | Subtle organic shake, grounded feel |
| `orbit` | Circular move around character |
| `jib up` | Crane rising to sky |
| `pan left/right` | Horizontal rotation |
| `tripod` | Locked static shot |
| `drone shot` | Aerial perspective |
| `360 roll` | Full rotation (disorienting, use sparingly) |
| `camera follows` | Tracks protagonist movement |
| `first-person POV` | Immersive subjective shot |

**First + Last Frame control:** Set start frame (generated image) + end frame (target pose/position) = complete movement control.

**SnapDrama integration point:** Scene schema (`mastra/schemas.ts`) + video gen agent
**Status:** ⚠️ Gap — no `cameraMovement` field in scene schema

---

## Model Selection Guide

### Video Models

| Model | Best for | Limitation |
|-------|----------|------------|
| **Kling 3** | Complex lighting, close-up drama, skin detail, fine hair | — |
| **Seedance 2.0** (ByteDance) | Dynamic movement, action, combat, physics | Restrictive on real people / IP |

**Rule:** Drama / dialogue scenes → Kling 3. Action / movement-heavy → Seedance 2.0.

### Image Models

| Model | Best for |
|-------|----------|
| **Midjourney v8** | Aesthetic quality, cinematic feel, starting point |
| **Flux2** | Photorealism, consistent outputs |
| **Imagen4** | High fidelity, text-accurate |

---

## Common AI Video Tells (Avoid These)

| Tell | Root cause | Fix |
|------|-----------|-----|
| Oversaturated colors | Default model settings | Specify desaturation in prompt |
| Airbrushed perfect skin | Image gen default | Step 4: skin enhancement |
| Floating camera | No camera spec | Explicit camera movement vocab |
| Matted hair | Low base image quality | Higher res + Magnific upscale |
| Identical walk cycles in crowds | Model limitation | Avoid large crowd scenes or composite |
| Physics nonsense (ropes, objects) | Text-to-video | Use image-to-video with clear first frame |
| Inconsistent character between shots | No consistency lock | Step 3: grid prompting |

---

## SnapDrama Pipeline — Proposed Enhancements

```
Brief
  │
  ▼ storyPlanningWorkflow (unchanged)
Bible (arc, beats, characters, locations)
  │
  ▼ scriptGenerationWorkflow (unchanged)
ScriptPackage (scripts, charVoiceProfiles)
  │
  ▼ [NEW] characterGridWorkflow
CharacterGrids (9-frame reference grids per character + location)
  │
  ▼ criticOptimizerWorkflow (unchanged)
CriticReport
  │
  ▼ mediaAgentsWorkflow (enhanced)
    ├── Scene Design Agent → meta-prompt with camera vocab
    ├── Image Gen Agent → Flux2/Imagen4 from meta-prompt
    ├── [NEW] Skin Enhance → post-process image
    ├── Voice Synth Agent (unchanged)
    └── Video Gen Agent → Kling3 or Seedance2 (scene-type selector)
          ↓ first frame = enhanced image
          ↓ camera movement = from scene schema
MediaPackage → R2
```

---

## Schema Changes Needed

```typescript
// mastra/schemas.ts — add to SceneSchema
cameraMovement: z.string(), // e.g. "dolly in, handheld"
cameraType: z.string(),     // e.g. "ARRI Alexa 35mm anamorphic"
videoModel: z.enum(['kling3', 'seedance2']), // scene-type selector
```

---

## Backlog

- [ ] Add meta-prompt template to Scene Design Agent
- [ ] Build `characterGridWorkflow` for consistency lock
- [ ] Add `cameraMovement` + `cameraType` to scene schema
- [ ] Add skin enhancement step to `mediaAgentsWorkflow`
- [ ] Implement Kling3 vs Seedance2 selector based on scene `actionIntensity` score
- [ ] Evaluate Higgsfield API for skin enhance + video gen in single subscription
- [ ] Test Seedance 2.0 content restrictions against SnapDrama character types

---

## Tool Stack Summary

| Stage | Tool | API Available |
|-------|------|--------------|
| Meta prompting | Claude / Seed 2 Pro | ✅ |
| Image gen | Flux2, Imagen4 | ✅ Pixazo |
| Grid prompting | Gemini / Nano Banana | ⚠️ Check |
| Skin enhancement | Magnific / Higgsfield | ⚠️ Check |
| Video gen | Kling 3 | ✅ Pixazo |
| Video gen | Seedance 2.0 | ✅ BytePlus |
