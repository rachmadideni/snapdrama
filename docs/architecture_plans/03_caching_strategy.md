# 03 — Caching Strategy

## Why Caching Is Existential

Bootstrap budget = $X/month. Without caching:

| Asset | Cost per gen | Re-runs per project | Wasted $ if no cache |
|-------|-------------|--------------------|--------------------|
| LLM (story) | $0.10 | 5-10 | $0.50-$1.00 |
| LLM (script, full series) | $5.00 | 5-10 | $25-$50 |
| Image (per scene) | $0.05 | 3-5 | $9 (60ep × 3 scenes × 3 retries) |
| Video (per scene) | $0.50 | 1-3 | $90-$270 |
| Voice (per minute) | $0.30 | 1-2 | $5-$10 |

**Expected savings with cache:** 50-80% on regeneration loops. Pays for engineering time within first project.

---

## Idempotency Key Strategy

Every cacheable operation gets a deterministic key from input fingerprint.

```typescript
type CacheKey = {
  stage: 'story' | 'script' | 'critic' | 'image' | 'video' | 'voice'
  inputHash: string  // SHA256 of normalized input
  promptVersion: string  // from prompt registry
  modelId: string  // exact model + version
  providerVersion?: string  // e.g. seed-2-0-pro-260328

  // Optional namespace
  projectId?: string  // for project-scoped caches
}

function cacheKey(k: CacheKey): string {
  return `${k.stage}:${k.modelId}:${k.promptVersion}:${k.inputHash}`
}
```

### Input Hashing

```typescript
function hashInput(input: unknown): string {
  // Stable JSON serialization (sorted keys, no whitespace)
  const stable = JSON.stringify(input, Object.keys(input).sort())
  return sha256(stable).slice(0, 16)  // 16 hex chars enough
}
```

**Critical:** must be stable. Floating-point fields, dates, random IDs ruin cache hit rate. Normalize before hash.

---

## Three-Tier Cache

### Tier 1: In-Memory (Process)

```typescript
// LRU cache, 100MB cap, per-worker
import LRU from 'lru-cache'

const memCache = new LRU<string, CachedResult>({
  max: 1000,
  maxSize: 100 * 1024 * 1024,
  sizeCalculation: (v) => JSON.stringify(v).length,
  ttl: 1000 * 60 * 60  // 1hr
})
```

**Hit window:** within single pipeline run (e.g., script regen after critic flag).
**Miss recovery:** check Tier 2.

### Tier 2: Redis (Cross-Process)

```typescript
// Shared cache across worker pool
async function redisCacheGet(key: string): Promise<CachedResult | null> {
  const blob = await redis.get(`cache:${key}`)
  return blob ? JSON.parse(blob) : null
}

async function redisCacheSet(key: string, value: CachedResult, ttlSec = 86400 * 7) {
  await redis.setex(`cache:${key}`, ttlSec, JSON.stringify(value))
}
```

**Hit window:** within ~1 week of any pipeline run.
**TTL by tier:** LLM results 7d, image 30d, video 90d (regenerating video is most expensive).

### Tier 3: Postgres + R2 (Permanent Artifact Store)

```typescript
// For successful production-mode artifacts only
// Indexed by inputHash + promptVersion
table generated_artifacts (
  id uuid pk,
  cache_key text unique not null,
  stage text not null,
  input_hash text not null,
  prompt_version text not null,
  model_id text not null,
  output_blob jsonb,        -- for text artifacts (Bible, Script)
  output_r2_path text,       -- for binary artifacts (image, video, audio)
  cost_usd numeric(10, 4),
  generated_at timestamptz,
  used_in_projects text[]    -- multi-project reuse tracking
)
```

**Hit window:** indefinite (only invalidated by explicit `forceRegen`).
**Cross-project reuse:** identical inputs across projects = cache hit. Worth tracking for dataset reuse.

---

## Cache Lookup Flow

```typescript
async function getCachedOrGenerate<T>(
  key: CacheKey,
  generator: () => Promise<{ output: T, cost: Cost }>
): Promise<{ output: T, cost: Cost, cacheHit: 'mem' | 'redis' | 'pg' | false }> {
  const k = cacheKey(key)

  // Tier 1: in-memory
  const mem = memCache.get(k)
  if (mem) return { ...mem, cacheHit: 'mem', cost: { usd: 0, tokens: 0, durationMs: 0 } }

  // Tier 2: redis
  const redis = await redisCacheGet(k)
  if (redis) {
    memCache.set(k, redis)
    return { ...redis, cacheHit: 'redis', cost: { usd: 0, tokens: 0, durationMs: 0 } }
  }

  // Tier 3: postgres (only for expensive stages)
  if (['image', 'video', 'voice'].includes(key.stage)) {
    const pg = await pgArtifactGet(k)
    if (pg) {
      memCache.set(k, pg)
      await redisCacheSet(k, pg)
      return { ...pg, cacheHit: 'pg', cost: { usd: 0, tokens: 0, durationMs: 0 } }
    }
  }

  // Miss → generate
  const result = await generator()
  await Promise.all([
    memCache.set(k, result),
    redisCacheSet(k, result),
    isExpensive(key) && pgArtifactSet(k, result)
  ])
  return { ...result, cacheHit: false }
}
```

---

## Cache Invalidation

Three mechanisms.

### 1. Explicit `forceRegen`

```typescript
// In job payload
options.forceRegen: ['image']

// In worker
if (options.forceRegen?.includes(stage)) {
  await invalidateCache(stage, projectId)
  // proceed to generation, skip cache lookup
}
```

### 2. Prompt Version Bump

When `prompts/sceneDesigner/v3.md` becomes `v4.md`, cache keys change automatically (promptVersion is part of key). Old cache entries remain (for rollback) but new requests miss.

### 3. Provider Version Change

When `LLM_GENERATION_MODEL=seed-2-0-pro-260328` becomes `seed-2-0-pro-260601`, cache keys change. Previous outputs accessible only by replaying with old config.

---

## What NOT to Cache

| Asset | Why not |
|-------|---------|
| Critic loop intermediates | Loops vary by score; caching prevents convergence |
| Streaming token responses | Tier 1 only (transient) |
| Operator manual edits | These ARE the truth; persist separately |
| RAG memory queries | Always fresh against latest index |
| Anything with `mode: 'draft'` | Draft results inherently cheap, not worth pg/redis cost |

---

## Hit Rate Monitoring

```typescript
// metric per stage per tier
metrics.increment('cache.lookup', { stage, tier, hit: bool })
metrics.gauge('cache.hit_rate', hitCount / totalCount, { stage })
```

**Target hit rates (after 10+ projects):**
- Story stage: 5% (every brief unique)
- Script stage: 3% (depends on Bible)
- Image stage: 30-40% (scene types repeat)
- Video stage: 60-70% (highest reuse — pays the most)
- Voice stage: 40-50% (recurring lines/tones)

**If hit rate < target:** investigate input normalization (fp drift, ordering).

---

## Cross-Project Asset Reuse

For long-term cost win, identify reusable assets across projects.

### Reusable

| Asset | Reuse condition |
|-------|-----------------|
| Generic location refs (cafe, street, office) | Same prompt + style |
| Stock voice profiles | Same voice ID + params |
| Common SFX (door slam, footsteps) | Same seed + duration |
| Subtitle templates | Same font + style |

### NOT Reusable

| Asset | Reason |
|-------|--------|
| Character refs | Project-specific |
| Episode scripts | Project-specific narrative |
| Beat sheets | Project-specific arc |

### Impl

```typescript
// Add `scope` to artifact
table generated_artifacts {
  ...
  scope text,  -- 'project:<id>' | 'org:<id>' | 'global'
}

// Lookup checks scope match
function pgArtifactGet(key, projectId) {
  // First try project-scoped
  // Then org-scoped (if same org)
  // Then global (stock assets)
}
```

---

## Backlog

- [ ] Implement `cacheKey()` + `hashInput()` utilities
- [ ] Set up LRU memory cache in worker
- [ ] Wire Redis cache layer
- [ ] Migrate `generated_artifacts` table from `08_storage_schema.md`
- [ ] Add cache hit metrics to all stages
- [ ] Build operator UI: cache stats dashboard, manual invalidation
- [ ] Implement scope-based cross-project asset lookup (after 5+ projects)
- [ ] Add cache cleanup cron (delete artifacts unused for 90d)
