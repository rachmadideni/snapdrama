# 00 — System Overview

## What SnapDrama Is

AI-native microdrama factory. Input: logline + brief. Output: 60-episode 9:16 vertical video series. Fully automated multi-agent pipeline. Operator UI for steering and review.

**Production cadence target:** 1 brief → 60 episodes in <72 hours, <$X total cost (TBD in [06_cost_economics.md](06_cost_economics.md)).

---

## System Map (High Level)

```
┌────────────────────────────────────────────────────────────────────┐
│                      OPERATOR STUDIO (web/)                        │
│  Brief form → Trigger → Live trace → Review → Steer → Publish      │
└──────────────┬─────────────────────────────────┬───────────────────┘
               │ HTTP/SSE                        │ HTTP
               ▼                                 ▼
┌──────────────────────────────┐   ┌────────────────────────────────┐
│   PIPELINE ORCHESTRATOR      │   │      DATA LAYER                │
│   (worker/ + BullMQ)         │   │  Postgres (Drizzle)            │
│                              │   │  pgvector (memory/RAG)         │
│  ┌────────────────────────┐  │   │  Redis (queue, locks, cache)   │
│  │  STORY    SCRIPT       │  │   │  MinIO/R2 (assets, manifests)  │
│  │  PLANNING GENERATION   │  │   └────────────────────────────────┘
│  │      ↓        ↓        │  │              ▲
│  │  CRITIC    MEDIA       │  │              │
│  │ OPTIMIZER AGENTS       │  │              │
│  └────────────────────────┘  │              │
│  Mastra workflows + agents   │              │
└──────────────┬───────────────┘              │
               │ via adapter layer            │
               ▼                              │
┌─────────────────────────────────────────────┴────────────────────┐
│              EXTERNAL PROVIDERS (replaceable)                    │
│  LLM: BytePlus Ark, Anthropic, Ollama (local fallback)           │
│  Image: Flux2, Imagen4, Midjourney (manual)                      │
│  Video: Kling3, Seedance2, Pixverse                              │
│  Voice: ElevenLabs, BytePlus voice                               │
└──────────────────────────────────────────────────────────────────┘
```

---

## Current State (2026-05-07)

### What Works
- 4-stage Mastra pipeline wired end-to-end (Story → Script → Critic → Media)
- 19 agents registered, 4 workflows
- BullMQ worker pulling jobs, dispatching to Mastra runners
- Web UI: brief form → trigger → status polling → manual prompt injection routes
- Postgres single-table JSONB storage of project state
- MinIO bucket for asset uploads
- Docker compose: PG + MinIO local dev
- Mock mode (`PIPELINE_MOCK=true`) for testing without LLM cost

### What's Missing (Critical Gaps)
1. **No DB persistence between stages** — outputs live only in job results
2. **No cache layer** — re-runs re-pay all costs
3. **No prompt versioning** — instructions hardcoded in agent files
4. **No real media gen wired** — image/video/audio URLs are placeholders
5. **No cost tracking** — flying blind on per-scene economics
6. **No retry / fallback chain** — single provider failure = full job failure
7. **No character consistency lock** — biggest risk for 60-ep coherence
8. **Stub RAG** — `memoryLookupTool` and signal extractor not wired to pgvector
9. **No auth on web API** — open endpoints
10. **Worker swallows errors in mock mode** — false positives during testing

### What's Risky
- **Mastra abstraction lock-in**: 19 agents tightly coupled to Mastra. Switching framework = full rewrite.
- **JSONB schema drift**: single column stores entire pipeline state with no migrations or normalization
- **No idempotency keys**: re-triggering same brief creates duplicate work
- **Hardcoded model routing**: `LLM_GENERATION_MODEL` env var = all generation uses same model. No per-stage tuning.

---

## Architectural Principles (Non-Negotiable)

### 1. Adapter-First, Provider-Last
Every external provider behind an adapter interface. Provider name configurable via env. Switching = swap config + adapter impl, not core code.

### 2. Cache What's Expensive
Image gen = ~$0.05. Video gen = ~$0.50. Voice = $0.30/min. Always check cache before generating. Idempotency keys derived from input fingerprint.

### 3. Prompts in Files, Not Code
`prompts/{agent}/{version}.md` files. Agent code loads by ID + version. Enables A/B test, rollback, audit.

### 4. Persist at Every Stage Boundary
Bible, ScriptPackage, CriticReport, MediaPackage = each stored in normalized table. Pipeline can resume from any stage.

### 5. Two-Tier Quality
- **Draft mode** — cheap models, fast feedback for operator iteration
- **Production mode** — expensive models, full critic loops, final assets

### 6. Bound the Blast Radius
Every job has a budget cap (USD + token count). Pipeline halts and asks operator if exceeded.

### 7. Operator Override Everywhere
AI generation is suggestion, not gospel. Operator can edit/reject any output between stages.

---

## Stage Contracts (Immutable Interfaces)

```typescript
// Each stage is a pure function: input → output + cost + trace
type Stage<TIn, TOut> = (input: TIn) => Promise<{
  output: TOut
  cost: { usd: number; tokens: number; durationMs: number }
  trace: AgentTrace[]
  cacheHit: boolean
  promptVersion: string  // for reproducibility
}>

// Pipeline composition
Brief → storyPlanning(Brief) → Bible
Bible → scriptGeneration(Bible) → ScriptPackage
ScriptPackage → criticOptimizer(ScriptPackage) → CriticReport
{Bible, ScriptPackage, CriticReport} → mediaAgents(...) → MediaPackage
```

Detailed contracts in [01_pipeline_architecture.md](01_pipeline_architecture.md).

---

## Decision Log

| Date | Decision | Why |
|------|----------|-----|
| 2026-04-XX | Mastra over LangGraph | TS-first, less ceremony, fits monorepo |
| 2026-04-XX | BullMQ over inline jobs | Long-running pipeline, retry semantics, isolation |
| 2026-05-XX | Drop ndstudio integration | Account banned during testing, vendor-locked |
| 2026-05-XX | BytePlus Ark Seed 2 Pro | OpenAI-compatible, cheap, no IP restrictions for text |
| 2026-05-XX | MinIO local → R2 prod | S3-compatible, zero rewrite at cutover |

---

## Reading Map for New Contributors

1. Read this file (00).
2. Read [CLAUDE.md](../../CLAUDE.md) at repo root.
3. Read [01_pipeline_architecture.md](01_pipeline_architecture.md).
4. Pick one of: 02 (consistency) or 04 (adapters) based on task.
5. Browse [docs/decisions/](../decisions/) for prior ADRs.
