# 05 — Prompt Versioning

## Why Prompts Are Code

Prompts determine output quality more than any other variable. Treating them as ad-hoc strings buried in agent files = production disaster:

| Problem | Without versioning | With versioning |
|---------|-------------------|-----------------|
| Quality regression after tweak | Hard to trace, impossible to revert | `git log` + checkout prior version |
| A/B testing | Manual, error-prone | Built-in, deterministic |
| Different prompt per use case | Code branches inside agent | Multiple versioned files |
| Audit "why did this output happen?" | Reconstruct from memory | Look up `promptVersion` in trace |
| Operator iteration | Requires deploy | Edit file, hot-swap |
| Cache invalidation on prompt change | Manual, easy to miss | Auto (cache key includes version) |

---

## Folder Structure

```
mastra/prompts/
├── registry.ts                       # central loader
├── story/
│   ├── arc-generator/
│   │   ├── v1.md
│   │   ├── v2.md
│   │   └── v3.md                     # current default
│   ├── beat-planner/
│   │   ├── v1.md
│   │   └── v2.md
│   ├── continuity-checker/
│   │   └── v1.md
│   └── critic-planner/
│       └── v1.md
├── script/
│   ├── voice-profiler/
│   │   └── v1.md
│   ├── dialogue-writer/
│   │   ├── v1.md
│   │   ├── v2.md
│   │   └── v3.md
│   └── ...
├── critic/
│   ├── holistic-critic/
│   │   └── v1.md
│   └── ...
└── media/
    ├── scene-designer/
    │   ├── v1.md
    │   └── v2.md                     # adds camera vocab (per AI_VIDEO_REALISM_PIPELINE)
    └── ...
```

**Convention:**
- File path = `prompts/<stage>/<agent-name>/v<N>.md`
- N starts at 1, monotonically increases
- Never delete old versions (rollback safety)
- Never edit existing version (immutability — bump version instead)

---

## Prompt File Format

```markdown
---
id: scene-designer/v2
parent: scene-designer/v1
created: 2026-05-07
author: deni
tags: [media, camera, realism]
description: Adds camera movement vocabulary per AI_VIDEO_REALISM_PIPELINE
breaking: false
---

# System

You are a cinematographer designing scene composition prompts for AI image generators.

For each scene, output a structured prompt covering:
- Camera type (e.g., ARRI Alexa, Sony Venice)
- Lens (e.g., 35mm anamorphic, 85mm prime)
- Composition (rule of thirds, Dutch angle, etc.)
- Lighting (golden hour, motivated practicals, etc.)
- Color grade (warm desaturated, cold blue, etc.)
- Camera movement: REQUIRED. Pick from: dolly in, dolly out, handheld, orbit, jib up, pan left/right, tripod, drone shot, camera follows, first-person POV.

# Few-shot examples

## Input
Scene: "Detective enters dimly lit warehouse, footsteps echoing"

## Output
{
  "cameraType": "ARRI Alexa Mini",
  "lens": "35mm anamorphic",
  "composition": "wide shot, character lower-left third, deep negative space",
  "lighting": "single shaft of moonlight from broken skylight, hard shadows",
  "colorGrade": "cold blue desaturated, ~5500K",
  "cameraMovement": "handheld, slow approach"
}

# Constraints

- Always output valid JSON matching SceneDesignSchema
- Never use camera type that doesn't exist
- Match lighting to scene mood (do not invent contradictions)
```

**Why markdown not JSON/YAML:**
- Front-matter for structured metadata
- Human-readable body
- Easy git diff
- Supports embedded code blocks for few-shot examples

---

## Registry

```typescript
// mastra/prompts/registry.ts
import fs from 'fs/promises'
import path from 'path'
import matter from 'gray-matter'

interface PromptDef {
  id: string
  version: string
  body: string
  meta: PromptMeta
  fingerprint: string  // sha256(body) for cache key stability
}

class PromptRegistry {
  private cache = new Map<string, PromptDef>()
  private defaultsByAgent = new Map<string, string>()

  async load(agentName: string, version?: string): Promise<PromptDef> {
    const v = version ?? this.defaultsByAgent.get(agentName) ?? await this.discoverLatest(agentName)
    const key = `${agentName}/${v}`

    if (this.cache.has(key)) return this.cache.get(key)!

    const filePath = path.join(__dirname, agentName, `${v}.md`)
    const raw = await fs.readFile(filePath, 'utf8')
    const { data, content } = matter(raw)

    const def: PromptDef = {
      id: `${agentName}/${v}`,
      version: v,
      body: content,
      meta: data as PromptMeta,
      fingerprint: sha256(content).slice(0, 16),
    }

    this.cache.set(key, def)
    return def
  }

  setDefault(agentName: string, version: string) {
    this.defaultsByAgent.set(agentName, version)
  }

  // Hot reload (dev only)
  async reload(agentName: string, version: string) {
    this.cache.delete(`${agentName}/${version}`)
    return this.load(agentName, version)
  }
}

export const prompts = new PromptRegistry()
```

### Defaults Config

```typescript
// mastra/prompts/defaults.ts
import { prompts } from './registry'

prompts.setDefault('story/arc-generator', 'v3')
prompts.setDefault('story/beat-planner', 'v2')
prompts.setDefault('script/dialogue-writer', 'v3')
prompts.setDefault('media/scene-designer', 'v2')
// ...
```

**Override via env:** `PROMPT_OVERRIDE_SCENE_DESIGNER=v1` for ad-hoc rollback without code change.

---

## Agent Integration

```typescript
// Before
const sceneDesignerAgent = new Agent({
  name: 'sceneDesigner',
  instructions: `You are a cinematographer...`  // hardcoded string
})

// After
async function buildSceneDesigner() {
  const prompt = await prompts.load('media/scene-designer')

  return new Agent({
    name: 'sceneDesigner',
    instructions: prompt.body,
    metadata: {
      promptId: prompt.id,
      promptVersion: prompt.version,
      promptFingerprint: prompt.fingerprint,
    }
  })
}

// In agent invocation
const result = await sceneDesignerAgent.run(input)
const trace: AgentTrace = {
  ...result,
  promptVersion: sceneDesignerAgent.metadata.promptVersion,
  promptFingerprint: sceneDesignerAgent.metadata.promptFingerprint,
}
```

**Critical:** `promptFingerprint` flows into cache key (see [03_caching_strategy.md](03_caching_strategy.md)) and into stored artifact metadata for reproducibility.

---

## A/B Testing

```typescript
// mastra/prompts/experiments.ts
type Experiment = {
  id: string
  agentName: string
  variants: { version: string, weight: number }[]  // weights sum to 1
  startedAt: Date
  endsAt?: Date
}

async function selectVersion(agentName: string, projectId: string): Promise<string> {
  const exp = activeExperiments.get(agentName)
  if (!exp) return prompts.getDefault(agentName)

  // Deterministic per-project assignment (sticky)
  const seed = sha256(projectId + exp.id)
  const r = parseInt(seed.slice(0, 8), 16) / 0xffffffff
  let cum = 0
  for (const v of exp.variants) {
    cum += v.weight
    if (r < cum) return v.version
  }
  return exp.variants[exp.variants.length - 1].version
}
```

**Result tracking:** quality score per `(agentName, version)` aggregated over N projects → pick winner.

---

## Rollback

When new prompt version causes quality regression:

```bash
# Option 1: Code change
# Edit mastra/prompts/defaults.ts, change v3 → v2
# Deploy

# Option 2: Env override (no deploy)
PROMPT_OVERRIDE_DIALOGUE_WRITER=v2

# Option 3: Per-project override (operator UI)
# Project settings → "Pin dialogue writer to v2"
```

**Cache impact on rollback:** v2 cache entries still valid. v3 cache entries remain (untouched, recoverable if v2 has its own regression).

---

## Prompt Diff & Review

```bash
# Compare versions
git diff mastra/prompts/script/dialogue-writer/v2.md mastra/prompts/script/dialogue-writer/v3.md

# History
git log --follow mastra/prompts/script/dialogue-writer/

# Review with PR
# Standard PR review process — prompts are code
```

---

## Anti-Patterns

| Anti-pattern | Why bad | Do instead |
|--------------|---------|-----------|
| Editing existing `vN.md` | Breaks reproducibility, invalidates cache silently | Bump to `v(N+1).md` |
| Inline string in agent file | No versioning, no audit | Always load from registry |
| Skipping version numbers | Confusing | Sequential always |
| One mega-prompt per agent | Hard to A/B specific behavior | Decompose into sub-agents |
| Storing prompts in DB | Loses git history, harder to PR review | Filesystem is the source |

---

## Backlog

- [ ] Create `mastra/prompts/` folder structure (mirror current agent stages)
- [ ] Extract current hardcoded prompts to v1 files
- [ ] Build `PromptRegistry` class with caching
- [ ] Build `defaults.ts`
- [ ] Add `promptFingerprint` to all agent traces
- [ ] Wire prompt fingerprint into cache key (`03_caching_strategy.md`)
- [ ] Add env override (`PROMPT_OVERRIDE_<AGENT_NAME>=vN`)
- [ ] Build experiment framework + result tracking
- [ ] Operator UI: prompt registry browser + per-project override
- [ ] Add hot-reload in dev mode
