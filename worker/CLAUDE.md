# @worker — BullMQ Pipeline Worker

Long-running job processor for SnapDrama pipeline. Pulls jobs from Redis queue, runs Mastra pipeline stages, reports progress.
See root `CLAUDE.md` for system-wide context.

---

## Why this package exists

Next.js API routes time out (10s–5min on serverless). Pipeline stages take 5–30 min.
Worker runs as a persistent Node.js process (Fly.io / Railway in prod), no timeout.

---

## Structure

```
worker/src/
├── index.ts           ← BullMQ Worker entry point, graceful shutdown
├── queues.ts          ← Queue definition, Redis connection, job types
└── jobs/
    └── pipeline.job.ts ← Job handler — switch on type, call mastra runners
```

---

## Job types

| type | Pipeline stages run |
|------|-------------------|
| `story` | Story/Planning only → Bible |
| `script` | Story → Script → ScriptPackage |
| `critic` | Story → Script → Critic → CriticReport |
| `media` | Story → Script → Critic → Media → MediaPackage |
| `full` | Same as `media` via `runFullPipeline()` |

All runners imported from `@snapdrama/mastra-pipeline` (workspace link to `mastra/`).

---

## Queue

- Queue name: `"pipeline"`
- Redis: `REDIS_URL` env var (default: `redis://localhost:6379`)
- Concurrency: `WORKER_CONCURRENCY` env var (default: 2)
- Lock duration: 1 hour (pipeline can run long)
- Retries: 2 attempts, exponential backoff 5s

---

## Progress reporting

`job.updateProgress(percent)` called at key stages. Consumer (Next.js API route) can poll:
```typescript
const job = await pipelineQueue.getJob(jobId);
const progress = job.progress; // 0–100
```

---

## Environment variables

```bash
REDIS_URL=redis://localhost:6379
WORKER_CONCURRENCY=2

# Inherited from mastra/ — needed for LLM + storage calls:
ANTHROPIC_API_KEY=
FAL_KEY=
ELEVENLABS_API_KEY=
CF_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=
R2_PUBLIC_URL=
DATABASE_URL=
```

---

## Scripts

```bash
npm run dev    # tsx watch — auto-reload on change
npm run start  # tsx — production run
```

## Run locally

```bash
# 1. Redis
docker run -p 6379:6379 redis:alpine

# 2. Worker (from project root)
npm install
cd worker && npm run dev

# 3. Enqueue test job
node --input-type=module <<'EOF'
import { pipelineQueue } from "./src/queues.ts";
await pipelineQueue.add("test", {
  type: "story",
  brief: {
    logline: "CEO marries maid for revenge.",
    genre: "revenge", tone: "dramatic", audience: "Female 25-45",
    language: "en", episodes: 10, episodeLengthSec: 90,
    format: "9:16", hooksNeeded: ["cliffhanger"], references: [],
  },
});
console.log("Job enqueued");
process.exit(0);
EOF
```

## Deployment (production)

Worker needs persistent process, not serverless. Options:
- **Fly.io** — `fly.toml` with `[processes] worker = "npm run start"`
- **Railway** — separate service, same repo
- **Docker** — `docker run @snapdrama/worker`

Do NOT deploy to Vercel (serverless timeout).
