# 07 — Failure Recovery

## Failure Modes Catalog

| Failure | Likelihood | Blast radius | Recovery cost |
|---------|-----------|--------------|---------------|
| Provider rate limit (429) | Daily | Single call | Retry w/ backoff |
| Provider 5xx | Weekly | Single call | Retry, then fallback |
| Provider auth fail (401/403) | Rare but hard | Full pipeline | Manual key rotation |
| LLM returns malformed JSON | Hourly | Single call | Repair + retry |
| LLM returns refusal/safety block | Sometimes | Single call | Reword prompt |
| Schema validation fail | Hourly | Single call | Repair + retry, then fail |
| Network timeout | Daily | Single call | Retry |
| Worker crash | Weekly | Active job | BullMQ auto-retry |
| Postgres connection drop | Rare | All in-flight jobs | Reconnect, requeue |
| Redis crash | Rare | Queue + cache | Reconnect, lose in-flight |
| MinIO/R2 unavailable | Rare | Asset upload/download | Retry, then fail-soft |
| Out of memory | Sometimes | Worker process | Reduce concurrency |
| Disk full (browser-image jobs) | Sometimes | Active job | Cleanup + retry |
| Pipeline budget exceeded | Often | Job halt | Operator approval |

---

## Retry Strategy

### Per-Operation Retry Config

```typescript
// mastra/lib/retry.ts
const RETRY_POLICIES = {
  llm_generate: {
    attempts: 3,
    backoff: { type: 'exponential', base: 1000, max: 30000 },
    retryOn: ['429', '500', '502', '503', '504', 'TIMEOUT', 'NETWORK'],
    failOn: ['401', '403', '400'],  // user errors, no point retrying
  },
  image_generate: {
    attempts: 2,  // expensive, retry less
    backoff: { type: 'exponential', base: 2000, max: 60000 },
    retryOn: ['429', '500', '503'],
    failOn: ['401', '403', '400', 'CONTENT_POLICY'],
  },
  video_generate: {
    attempts: 1,  // very expensive, single retry max
    backoff: { type: 'fixed', base: 5000 },
    retryOn: ['500', '503'],
    failOn: ['401', '403', '400', 'CONTENT_POLICY', '429'],  // don't retry rate limits — fall back instead
  },
  voice_synth: {
    attempts: 3,
    backoff: { type: 'exponential', base: 500, max: 10000 },
    retryOn: ['429', '500', '503', 'TIMEOUT'],
    failOn: ['401', '403', '400'],
  },
}

async function withRetry<T>(
  policyName: keyof typeof RETRY_POLICIES,
  fn: () => Promise<T>
): Promise<T> {
  const policy = RETRY_POLICIES[policyName]
  let lastError: Error | undefined

  for (let attempt = 1; attempt <= policy.attempts; attempt++) {
    try {
      return await fn()
    } catch (err) {
      const errCode = classifyError(err)

      if (policy.failOn.includes(errCode)) {
        throw err  // never retry user errors
      }

      if (!policy.retryOn.includes(errCode) || attempt === policy.attempts) {
        throw err
      }

      const delay = computeBackoff(policy.backoff, attempt)
      metrics.increment('retry.scheduled', { policy: policyName, attempt, errCode })
      await sleep(delay)
      lastError = err as Error
    }
  }

  throw lastError
}
```

### BullMQ Job-Level Retry

```typescript
// worker/src/queues.ts
new Queue('pipeline-orchestrator', {
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: 'exponential', delay: 5000 },
    removeOnComplete: { age: 24 * 3600, count: 1000 },
    removeOnFail: false,  // keep failed jobs for inspection
  }
})
```

**Two layers of retry:** operation-level (`withRetry`) for transient errors within a stage, job-level (BullMQ) for whole-job restart on worker crash.

---

## Fallback Chain (Composition with Adapter Layer)

See [04_provider_adapters.md](04_provider_adapters.md) for `withFallback` impl.

```typescript
// Combined: retry within provider, then fall back to next provider
async function robustGenerate(req: GenerateRequest) {
  return withFallback('llm', (provider) =>
    withRetry('llm_generate', () => provider.generate(req)),
    DEFAULT_CHAINS.llm_generation
  )
}
```

**Order:** retry (transient) → fallback (provider-wide) → fail-soft / fail-hard.

---

## Structured Output Failure Recovery

Most common failure: LLM returns malformed JSON or schema-violating output.

### Three-Tier Recovery

```typescript
async function generateStructured<T>(
  prompt: string,
  schema: ZodSchema<T>
): Promise<T> {
  const raw = await llm.generate({ prompt })

  // Tier 1: direct parse
  try {
    return schema.parse(JSON.parse(raw))
  } catch {}

  // Tier 2: jsonrepair (handles common LLM mistakes)
  try {
    const repaired = jsonrepair(raw)
    return schema.parse(JSON.parse(repaired))
  } catch {}

  // Tier 3: re-prompt with error feedback
  const retryPrompt = `${prompt}\n\nYour previous response failed validation:\n${raw}\n\nReturn valid JSON matching schema:\n${JSON.stringify(zodToJsonSchema(schema))}`
  const retry = await llm.generate({ prompt: retryPrompt })
  return schema.parse(JSON.parse(jsonrepair(retry)))
}
```

**If Tier 3 fails:** throw, rely on retry policy above. After all retries → operator alert.

---

## Graceful Degradation

System should produce *something* even when providers are degraded.

### Degradation Matrix

| Failure | Full mode | Degraded mode | Last-resort mode |
|---------|-----------|---------------|------------------|
| All LLM providers down | Halt | Use Ollama local (slower, lower quality) | Fail with operator alert |
| Image gen down | Halt | Use stock image library | Skip scene, use placeholder |
| Video gen down | Halt | Use Ken Burns on still image | Skip video, audio + subtitles only |
| Voice synth down | Halt | Use system TTS (eSpeak) | Subtitles only |
| Postgres down | Halt all | Cache in Redis, replay later | Halt |
| Redis down | Halt all | In-memory only (no shared cache) | Halt |
| Storage (R2) down | Halt | Local filesystem | Halt |

### Implementation Pattern

```typescript
async function generateImageWithDegradation(req: ImageRequest): Promise<ImageResult> {
  try {
    return await withFallback('image', p => p.generateImage(req), DEFAULT_CHAINS.image_scene)
  } catch (err) {
    // All providers failed → degraded mode
    metrics.increment('image.degraded')

    if (DEGRADATION_ENABLED) {
      const stock = await pickStockImage(req)
      if (stock) return { ...stock, degraded: true, reason: 'all_providers_failed' }
    }

    throw err  // fail-hard if degradation disabled
  }
}
```

**Rule:** degraded outputs MUST be flagged in metadata so operator can see + reject.

---

## Dead-Letter Queue

```typescript
// Failed jobs after all retries land here
new Queue('dead-letter', {
  defaultJobOptions: { removeOnComplete: false, removeOnFail: false }
})

// In main worker
worker.on('failed', async (job, err) => {
  if (job.attemptsMade >= job.opts.attempts) {
    await deadLetterQueue.add(job.name, {
      originalJob: job.data,
      error: err.message,
      stack: err.stack,
      finalAttempt: job.attemptsMade,
      timestamp: Date.now(),
    })
    await notifyOperator({ type: 'job_dead_lettered', jobId: job.id, error: err.message })
  }
})
```

**Dead-letter handling:**
- Operator UI: dead-letter inspection panel
- Manual retry button (retries with same input)
- "Edit and retry" button (operator modifies input first)
- Auto-purge after 30 days

---

## Idempotency for Safe Retries

Retries must not produce duplicate effects (double-charge, double-publish).

### Idempotency Key

```typescript
// Every external mutation includes idempotency key
async function publishToCDN(asset: Asset) {
  const idemKey = `publish:${asset.id}:${asset.hash}`

  if (await alreadyDone(idemKey)) {
    return await getResult(idemKey)
  }

  const result = await cdn.publish(asset)
  await markDone(idemKey, result, ttl: 7 * 86400)
  return result
}
```

### Cost Event Deduplication

```sql
-- Prevent double-billing on retry
ALTER TABLE cost_events ADD COLUMN idempotency_key text UNIQUE;

-- Insert with ON CONFLICT
INSERT INTO cost_events (...) VALUES (...)
ON CONFLICT (idempotency_key) DO NOTHING;
```

---

## Operator Notification Channels

```typescript
type Notification = {
  type: 'job_failed' | 'budget_alert' | 'job_dead_lettered' | 'consistency_drift'
  severity: 'info' | 'warning' | 'critical'
  projectId?: string
  jobId?: string
  message: string
  actions?: { label: string, href: string }[]
}

async function notifyOperator(n: Notification) {
  // In-app: write to notifications table → SSE to UI
  // External: webhook to Slack/Discord/email per severity
  if (n.severity === 'critical') {
    await sendEmail(OPERATOR_EMAIL, n)
  }
  if (n.severity !== 'info') {
    await sendSlack(SLACK_WEBHOOK, n)
  }
  await db.insert(notifications).values(n)
}
```

---

## Failure Drill Checklist (Quarterly)

Run these manually each quarter to verify recovery works:

- [ ] Disable BytePlus Ark → verify Anthropic fallback kicks in
- [ ] Inject 500 errors → verify retry happens
- [ ] Inject malformed JSON → verify repair + reprompt works
- [ ] Kill Redis → verify worker reconnects
- [ ] Fill disk on worker → verify graceful failure (no data loss)
- [ ] Trigger budget cap → verify halt + operator alert
- [ ] Send malformed input → verify schema validation rejects cleanly
- [ ] Restore from dead-letter → verify retry works

Document results in [docs/decisions/](../decisions/).

---

## Backlog

- [ ] Implement `withRetry` + retry policies
- [ ] Wire BullMQ job-level retry config
- [ ] Implement dead-letter queue + handler
- [ ] Build dead-letter inspection UI
- [ ] Add `degraded` flag to all asset types
- [ ] Implement degradation strategies for each provider domain
- [ ] Add idempotency keys to all external mutations
- [ ] Build notification system (in-app + Slack/email)
- [ ] Run first failure drill (Q3 2026)
