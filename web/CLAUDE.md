# @web — SnapDrama Operator Studio

Next.js 16 + React 19 + Tailwind v4 + shadcn/ui frontend.
Operator UI untuk trigger pipeline, monitor job progress, edit arc + beat sheets.
Lihat root `CLAUDE.md` untuk system-wide context dan data flow.

---

## Stack

| Layer | Tech |
|-------|------|
| Framework | Next.js 16 App Router |
| UI | React 19 + Tailwind v4 + shadcn/ui |
| State | Zustand (client), TanStack Query (server state) |
| Forms | React Hook Form + Zod |
| Job queue | BullMQ + ioredis (enqueue only — worker/ yang jalankan) |

---

## Struktur

```
web/
├── app/
│   ├── layout.tsx          ← QueryProvider wraps semua pages
│   ├── page.tsx            ← homepage / dashboard
│   └── api/
│       ├── pipeline/
│       │   ├── start/route.ts   ← POST: enqueue job, return { jobId }
│       │   └── status/route.ts  ← GET: poll job state + progress
│       └── stream/route.ts      ← GET: SSE stream job progress
├── lib/
│   ├── queue.ts            ← BullMQ queue connection (enqueue only)
│   └── query.tsx           ← TanStack QueryProvider
└── components/             ← shadcn/ui components (generated via npx shadcn add)
```

---

## API Routes

### POST /api/pipeline/start
Enqueue pipeline job ke BullMQ. Return `{ jobId }`.

```typescript
const res = await fetch("/api/pipeline/start", {
  method: "POST",
  body: JSON.stringify({ type: "full", brief: { ... } }),
});
const { jobId } = await res.json();
```

### GET /api/pipeline/status?jobId=xxx
Poll job state.

```typescript
const { state, progress, result } = await fetch(`/api/pipeline/status?jobId=${jobId}`).then(r => r.json());
// state: "waiting" | "active" | "completed" | "failed"
// progress: 0–100
```

### GET /api/stream?jobId=xxx
SSE stream progress real-time.

```typescript
const es = new EventSource(`/api/stream?jobId=${jobId}`);
es.onmessage = (e) => {
  const { type, progress, result } = JSON.parse(e.data);
};
```

---

## Komponen yang akan dibangun (dari mockup)

| Komponen | File | Fungsi |
|----------|------|--------|
| `<AgentPipeline />` | components/agent-pipeline.tsx | Stepper Story→Script→Critic→Media |
| `<AgentTrace />` | components/agent-trace.tsx | Live streaming agent thoughts |
| `<BriefForm />` | components/brief-form.tsx | Input form logline + settings |
| `<CriticScore />` | components/critic-score.tsx | Score bar per axis |
| `<BeatSheet />` | components/beat-sheet.tsx | Beat list per episode (drag to reorder) |
| `<EpisodeMatrix />` | components/episode-matrix.tsx | Grid semua episode + status pipeline |
| `<AgentChat />` | components/agent-chat.tsx | Chat steer panel |

Mockup lengkap: `docs/MOCKUP_STORY_AGENT.md`

---

## Add shadcn component

```bash
npx shadcn@latest add button
npx shadcn@latest add form
npx shadcn@latest add input
npx shadcn@latest add select
npx shadcn@latest add progress
npx shadcn@latest add card
npx shadcn@latest add badge
npx shadcn@latest add textarea
```

---

## Environment variables

```bash
REDIS_URL=redis://localhost:6379   # sama dengan worker/

# Tidak butuh ANTHROPIC_API_KEY — web/ tidak call LLM langsung
# Pipeline dijalankan oleh worker/ process
```

---

## Scripts

```bash
npm run dev    # Next.js dev server :3000
npm run build
npm run lint
```

## Jalankan lokal (full stack)

```bash
# Terminal 1 — Redis
docker run -p 6379:6379 redis:alpine

# Terminal 2 — Worker (jalankan pipeline jobs)
cd worker && npm run dev

# Terminal 3 — Web
cd web && npm run dev
```
