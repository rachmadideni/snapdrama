# 09 — Publishing & Analytics Loop

## Why The Feedback Loop Matters

Producing 60 episodes is half the job. The other half: knowing **which episodes worked, why, and feeding signals back into the next project**.

Without this loop:
- Repeat the same mistakes across projects
- No improvement in quality scoring or hook patterns
- RAG memory degrades into stale data
- Operator iterates blind

With this loop:
- Each project trains the next
- Critic agent gets smarter over time
- Pattern library compounds value
- Cost per quality unit drops

---

## Publishing Targets

| Platform | Format | API status | Priority |
|----------|--------|-----------|----------|
| TikTok | 9:16 MP4 < 10min | OAuth + Creator API | P0 |
| YouTube Shorts | 9:16 MP4 < 60s | YouTube Data API v3 | P0 |
| Instagram Reels | 9:16 MP4 < 90s | Graph API | P1 |
| Snapchat Spotlight | 9:16 MP4 < 60s | Snap Kit | P2 |
| Custom CDN / web | 9:16 + 16:9 | Direct R2 | P0 (ours) |

---

## Publish Pipeline

```
MediaPackage (final.mp4 per episode)
  │
  ▼
[CDN PUBLISH] — push to R2 + Cloudflare CDN edge
  │
  ▼
[PLATFORM PUBLISH] — fan out to TikTok/YouTube/IG
  │  (per platform: format check → upload → metadata → schedule)
  ▼
[TRACK] — store platform IDs (tiktokVideoId, ytVideoId, etc)
  │
  ▼
[ANALYTICS POLL] — cron every 1h pulls metrics
  │
  ▼
[SIGNAL EXTRACT] — what worked, what didn't
  │
  ▼
[RAG INDEX] — feed back into pattern_library
```

---

## Publish Job Schema

```typescript
type PublishJob = {
  id: string
  projectId: string
  episodeNum: number
  platforms: Platform[]
  scheduledFor?: Date  // optional, otherwise immediate
  metadata: {
    title: string
    description: string
    hashtags: string[]
    thumbnailUrl?: string
  }
  status: 'pending' | 'publishing' | 'published' | 'failed'
  platformResults: Record<Platform, {
    status: 'success' | 'failed'
    platformVideoId?: string
    platformUrl?: string
    error?: string
    publishedAt?: Date
  }>
}

table publish_jobs (mirror of above schema)
```

---

## Per-Platform Adapters

Same pattern as [04_provider_adapters.md](04_provider_adapters.md).

```typescript
interface PublishAdapter {
  platform: Platform
  capabilities: {
    maxDurationSec: number
    supportedAspects: string[]
    supportsScheduling: boolean
    supportsHashtags: boolean
  }

  publish(req: {
    videoUrl: string
    title: string
    description: string
    hashtags: string[]
    scheduledFor?: Date
  }): Promise<{
    platformVideoId: string
    platformUrl: string
    publishedAt: Date
  }>

  getMetrics(platformVideoId: string): Promise<{
    views: number
    likes: number
    comments: number
    shares: number
    completionRate?: number
    avgWatchSec?: number
    fetchedAt: Date
  }>
}

// adapters/publish/
//   tiktok.ts
//   youtube-shorts.ts
//   instagram-reels.ts
```

---

## Analytics Schema

```sql
CREATE TABLE platform_publications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id),
  episode_num int NOT NULL,
  platform text NOT NULL,  -- tiktok | youtube-shorts | instagram-reels
  platform_video_id text NOT NULL,
  platform_url text NOT NULL,
  published_at timestamptz NOT NULL,
  metadata jsonb,
  UNIQUE (platform, platform_video_id)
);

CREATE TABLE platform_metrics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  publication_id uuid NOT NULL REFERENCES platform_publications(id) ON DELETE CASCADE,
  views bigint NOT NULL DEFAULT 0,
  likes bigint NOT NULL DEFAULT 0,
  comments bigint NOT NULL DEFAULT 0,
  shares bigint NOT NULL DEFAULT 0,
  completion_rate numeric(4, 3),  -- 0.000 - 1.000
  avg_watch_sec numeric(8, 2),
  fetched_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_metrics_publication ON platform_metrics(publication_id, fetched_at DESC);

-- Per-episode aggregate (denormalized for fast UI)
CREATE MATERIALIZED VIEW episode_performance AS
SELECT
  pp.project_id,
  pp.episode_num,
  pp.platform,
  pp.platform_url,
  latest.views,
  latest.likes,
  latest.comments,
  latest.shares,
  latest.completion_rate,
  latest.avg_watch_sec,
  EXTRACT(EPOCH FROM (now() - pp.published_at)) / 3600 AS age_hours,
  CASE WHEN latest.views > 0
    THEN latest.likes::float / latest.views ELSE 0
  END AS engagement_rate
FROM platform_publications pp
LEFT JOIN LATERAL (
  SELECT * FROM platform_metrics
  WHERE publication_id = pp.id
  ORDER BY fetched_at DESC LIMIT 1
) latest ON true;
```

---

## Metrics Polling Cron

```typescript
// worker/src/jobs/metrics-poll.job.ts
// Runs every 1 hour for first 24h, then every 24h for 7 days, then weekly for 30 days
async function pollMetricsJob() {
  const pubs = await db.select()
    .from(platformPublications)
    .where(/* age-based polling schedule */)

  for (const pub of pubs) {
    try {
      const adapter = selectPublishAdapter(pub.platform)
      const metrics = await adapter.getMetrics(pub.platformVideoId)
      await db.insert(platformMetrics).values({
        publication_id: pub.id,
        ...metrics,
      })
    } catch (err) {
      // log, don't fail whole batch
      metrics.increment('publish.poll_failed', { platform: pub.platform })
    }
  }

  await refreshMaterializedView('episode_performance')
}

// Schedule via BullMQ repeat
queue.add('poll-metrics', {}, { repeat: { every: 60 * 60 * 1000 } })  // hourly
```

---

## Signal Extraction (Feedback to RAG)

After episode has 24-72h of data, extract signals:

```typescript
async function extractEpisodeSignals(projectId: string, episodeNum: number) {
  const perf = await getEpisodePerformance(projectId, episodeNum)
  const script = await getEpisodeScript(projectId, episodeNum)

  // Was this episode a winner?
  const isWinner = perf.engagement_rate > AVG_ENGAGEMENT * 1.5
    && perf.completion_rate > 0.7

  if (!isWinner) return  // only learn from winners initially

  // Extract reusable patterns
  const signals = await llm.generate({
    prompt: `Analyze this winning episode. Extract:
      1. The hook pattern (first 3 seconds)
      2. Pacing rhythm
      3. Voice/tone signature
      4. Trope or story device used

    Episode: ${script.raw_text}
    Performance: ${JSON.stringify(perf)}`,
    schema: SignalExtractionSchema,
  })

  // Embed and persist to pattern_library
  for (const pattern of signals.patterns) {
    const embedding = await embed(pattern.content)
    await db.insert(patternLibrary).values({
      pattern_type: pattern.type,
      content: pattern.content,
      embedding,
      source_project_id: projectId,
      effectiveness_score: perf.engagement_rate,
      metadata: { episodeNum, performanceSnapshot: perf },
    })
  }
}
```

**Cron:** runs 72h after each episode publishes.

---

## RAG Feedback to Future Projects

```typescript
// In hookSpecialistAgent (next project)
const winningHooks = await memoryLookup({
  type: 'hooks',
  scope: { genre: brief.genre, tone: brief.tone },
  query: 'high-engagement first-3-second hooks for ' + brief.genre,
  topK: 10,
  filter: { effectiveness_score: { gte: 0.05 } }  // engagement_rate > 5%
})

const prompt = `Generate 5 hook options for new episode.
Examples of high-performing hooks in this genre:
${winningHooks.matches.map(m => '- ' + m.content).join('\n')}

Avoid these tropes (low-performing):
${losingTropes.map(t => '- ' + t.content).join('\n')}
`
```

**Result:** every project benefits from accumulated learnings.

---

## A/B Testing Across Platforms

For high-stakes episodes, publish 2-3 variants:

```typescript
type EpisodeVariant = {
  variantId: string
  episodeId: string
  diff: {
    title?: string
    hook?: string  // different first-3-sec script
    thumbnail?: string
  }
  publishStrategy: {
    platforms: Platform[]
    splitTraffic: 'all' | 'random_50_50'
  }
}

// After 48h, pick winner based on engagement_rate, propagate to all platforms
```

---

## Operator Analytics Dashboard

Required surfaces:

1. **Project performance** — total views/engagement across all episodes
2. **Per-episode leaderboard** — rank by engagement, with thumbnails
3. **Retention curves** — actual vs. predicted (from criticReport.retentionCurve)
4. **Platform mix** — which platforms convert best for this project
5. **Pattern library health** — how many patterns indexed, top-performing
6. **Cost vs revenue** — once revenue tracking exists

---

## Quality Score Calibration

Compare predicted (`criticReport.qualityScore`) vs actual (engagement-based):

```sql
CREATE VIEW critic_calibration AS
SELECT
  cr.project_id,
  s.episode_num,
  cr.quality_score->>'total' AS predicted_score,
  ep.engagement_rate * 100 AS actual_engagement,
  ep.completion_rate AS actual_completion
FROM critic_reports cr
JOIN scripts s ON s.script_package_id = cr.script_package_id
JOIN episode_performance ep ON ep.project_id = cr.project_id AND ep.episode_num = s.episode_num;

-- Quarterly: regression analysis to recalibrate critic agent
SELECT corr(predicted_score::float, actual_engagement) FROM critic_calibration;
```

**Goal:** correlation > 0.6. If lower, retrain/reprompt critic.

---

## Backlog

- [ ] Build `PublishAdapter` interface
- [ ] Implement TikTok + YouTube Shorts adapters (P0)
- [ ] Implement IG Reels adapter (P1)
- [ ] Schema: `platform_publications`, `platform_metrics`, `episode_performance` view
- [ ] Build metrics polling cron with age-based schedule
- [ ] Implement signal extraction job
- [ ] Wire RAG lookup into hookSpecialist + dialogueWriter agents
- [ ] Build operator analytics dashboard
- [ ] Add A/B variant publish flow
- [ ] Quarterly: critic calibration analysis + retraining
