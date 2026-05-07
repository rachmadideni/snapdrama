# 06 — Cost Economics

## Why Cost Tracking Is Existential

A bootstrap startup that doesn't track per-asset cost dies in the first profitable month — you scale revenue 10x, but your inference bill scales 11x. By the time you notice, runway is gone.

**Goal:** know cost per scene, per episode, per project before scaling beyond 5 projects.

---

## Unit Economics Targets

### Per-Episode Cost Budget (60-ep series)

| Stage | Target $ | Operations |
|-------|----------|------------|
| Story (whole series) | $1.00 | One-time arc + 60 beat sheets |
| Script (per episode) | $0.20 | Dialogue gen + voice profiling + critic |
| Critic (per episode) | $0.10 | Quality scoring + retention model |
| Image (per episode) | $0.50 | ~10 scenes × $0.05 |
| Voice (per episode) | $0.60 | ~2 min audio × $0.30 |
| Video (per episode) | $5.00 | ~10 scenes × $0.50 |
| **Per episode total** | **$6.40** | |
| **Per project (60 ep)** | **$385** | |

**Sustainability check:** if revenue per project < $1000, margin too thin for retries/regens. Target revenue ratio = 3-5x cost.

### Hard Caps (Per Job)

```typescript
const BUDGET_CAPS = {
  draft: { perJob: 5.00, perEpisode: 0.20 },        // testing
  production: { perJob: 500.00, perEpisode: 8.00 }, // production with 25% safety margin
  unlimited: { perJob: 5000.00, perEpisode: 100.00 } // research/spike, requires explicit flag
}
```

**On exceed:** halt pipeline, send operator alert, await approval to continue.

---

## Cost Model

```typescript
type Cost = {
  usd: number
  tokens?: { input: number, output: number }
  durationMs: number
  provider: string
  model: string
}

type StageCost = {
  stage: string
  costs: Cost[]
  total: number
  cacheSavings: number  // estimated $ saved by cache hits
  cacheHitRate: number
}

type ProjectCost = {
  projectId: string
  total: number
  byStage: Record<string, StageCost>
  byProvider: Record<string, number>
  startedAt: Date
  completedAt?: Date
}
```

---

## Cost Tracking Schema

```sql
-- DB: track every billable operation
CREATE TABLE cost_events (
  id uuid PRIMARY KEY,
  project_id uuid REFERENCES projects(id),
  job_id text,                -- BullMQ job ID
  stage text NOT NULL,         -- 'story' | 'script' | 'critic' | 'image' | 'video' | 'voice'
  operation text NOT NULL,     -- 'generate' | 'upscale' | 'cache_hit' | 'retry'
  provider text NOT NULL,      -- 'byteplus-ark' | 'flux2' | etc
  model text NOT NULL,
  cost_usd numeric(10, 6) NOT NULL,
  input_tokens int,
  output_tokens int,
  duration_ms int,
  cache_hit boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  metadata jsonb              -- prompt version, scene id, etc
);

CREATE INDEX idx_cost_events_project ON cost_events(project_id);
CREATE INDEX idx_cost_events_stage ON cost_events(stage);
CREATE INDEX idx_cost_events_created ON cost_events(created_at);
```

### Per-Project Rollup View

```sql
CREATE MATERIALIZED VIEW project_cost_summary AS
SELECT
  project_id,
  stage,
  COUNT(*) FILTER (WHERE cache_hit = false) AS gen_count,
  COUNT(*) FILTER (WHERE cache_hit = true) AS cache_hit_count,
  SUM(cost_usd) AS total_usd,
  AVG(duration_ms) AS avg_duration_ms,
  jsonb_object_agg(provider, SUM(cost_usd)) AS by_provider
FROM cost_events
GROUP BY project_id, stage;

-- Refresh after each pipeline completion
REFRESH MATERIALIZED VIEW CONCURRENTLY project_cost_summary;
```

---

## Cost Attribution Wrapper

```typescript
// mastra/lib/cost-tracker.ts
async function trackCost<T>(
  ctx: { projectId, jobId, stage, operation },
  fn: () => Promise<{ output: T, cost: Cost }>
): Promise<T> {
  const start = Date.now()
  try {
    const { output, cost } = await fn()
    await db.insert(cost_events).values({
      ...ctx,
      cost_usd: cost.usd,
      input_tokens: cost.tokens?.input,
      output_tokens: cost.tokens?.output,
      duration_ms: Date.now() - start,
      cache_hit: false,
      provider: cost.provider,
      model: cost.model,
    })
    return output
  } catch (err) {
    await db.insert(cost_events).values({
      ...ctx,
      cost_usd: 0,
      duration_ms: Date.now() - start,
      operation: ctx.operation + '_failed',
      metadata: { error: err.message },
    })
    throw err
  }
}

// Usage
const bible = await trackCost(
  { projectId, jobId, stage: 'story', operation: 'generate' },
  () => runStoryPlanning(brief)
)
```

---

## Budget Cap Enforcement

```typescript
// worker/src/budget-guard.ts
async function checkBudget(projectId: string, mode: PipelineMode): Promise<{
  withinBudget: boolean
  spent: number
  cap: number
  remaining: number
}> {
  const spent = await db
    .select({ total: sum(cost_events.cost_usd) })
    .from(cost_events)
    .where(eq(cost_events.project_id, projectId))
    .then(r => r[0].total ?? 0)

  const cap = BUDGET_CAPS[mode].perJob
  return { withinBudget: spent < cap, spent, cap, remaining: cap - spent }
}

// Before each stage in worker
const budget = await checkBudget(projectId, mode)
if (!budget.withinBudget) {
  await pauseJob(jobId, { reason: 'budget_cap_exceeded', spent: budget.spent, cap: budget.cap })
  await notifyOperator({ projectId, type: 'budget_alert', ...budget })
  return
}
```

---

## Provider Cost Reference (Update Quarterly)

```typescript
// mastra/lib/providers/cost-table.ts
// Source: provider pricing pages, last updated 2026-05-07
export const PROVIDER_COSTS = {
  llm: {
    'byteplus-ark/seed-2-0-pro-260328': {
      input: 0.0011,   // $/1k input tokens
      output: 0.0044,  // $/1k output tokens
    },
    'anthropic/claude-opus-4-7': {
      input: 0.015,
      output: 0.075,
    },
    'ollama/qwen2.5-snap': {
      input: 0,
      output: 0,
      runtimeCost: 'self-hosted',
    },
  },
  image: {
    'flux2/standard': { perImage: 0.025 },
    'imagen4/ultra': { perImage: 0.05 },
    'magnific/upscale-2x': { perImage: 0.10 },
  },
  video: {
    'kling3/standard-5s': { perVideo: 0.50 },
    'kling3/pro-10s': { perVideo: 1.50 },
    'seedance2/standard-5s': { perVideo: 0.40 },
    'pixverse/standard-3s': { perVideo: 0.20 },
  },
  voice: {
    'elevenlabs/multilingual-v2': { per1kChars: 0.30 },
    'byteplus-voice/standard': { per1kChars: 0.15 },
  },
}
```

**Auto cost calc:**
```typescript
function calcLLMCost(provider: string, model: string, inputTokens: number, outputTokens: number) {
  const rate = PROVIDER_COSTS.llm[`${provider}/${model}`]
  if (!rate) throw new Error(`No cost rate for ${provider}/${model}`)
  return (inputTokens / 1000) * rate.input + (outputTokens / 1000) * rate.output
}
```

---

## Regeneration Waste Tracking

```sql
-- How much money do we spend regenerating things we should've cached?
SELECT
  stage,
  COUNT(DISTINCT input_hash) AS unique_inputs,
  COUNT(*) AS total_calls,
  SUM(cost_usd) AS total_spent,
  SUM(cost_usd) - SUM(cost_usd) FILTER (WHERE call_index = 1) AS regen_waste_usd
FROM (
  SELECT
    *,
    ROW_NUMBER() OVER (PARTITION BY input_hash ORDER BY created_at) AS call_index
  FROM cost_events
  WHERE created_at > now() - interval '30 days'
    AND cache_hit = false
) sub
GROUP BY stage
ORDER BY regen_waste_usd DESC;
```

**Alert if `regen_waste_usd > 20% of total_spent`** = cache misconfigured.

---

## Operator UI: Cost Dashboard

Required surfaces:

1. **Per-project cost** — total + breakdown by stage, with budget bar
2. **Real-time burn rate** — spend per minute during active pipeline run
3. **Top expensive operations** — last 24h, sortable
4. **Cache hit rate** — per stage, with $ saved estimate
5. **Provider mix** — % of cost by provider (helps spot fallback overuse)
6. **Forecasted cost** — based on stage progress + historical avg

---

## Cost-Aware Mode Switching

```typescript
// Auto-degrade if budget tight
async function pickMode(projectId: string, requestedMode: PipelineMode) {
  const budget = await checkBudget(projectId, requestedMode)
  const remaining = budget.remaining
  const stagesLeft = await countStagesRemaining(projectId)
  const avgPerStage = await getAvgStageCost(requestedMode)

  if (remaining < stagesLeft * avgPerStage * 0.8) {
    // Budget too tight for production mode
    return 'draft'  // auto-degrade
  }
  return requestedMode
}
```

---

## Backlog

- [ ] Create `cost_events` table + materialized view
- [ ] Implement `trackCost` wrapper
- [ ] Wire all provider adapters to populate `cost.usd`
- [ ] Build `PROVIDER_COSTS` reference, schedule quarterly update
- [ ] Implement budget cap enforcement in worker dispatch
- [ ] Build operator cost dashboard
- [ ] Add regen waste alert (cron, daily)
- [ ] Track per-project margin (revenue - cost) once revenue model exists
