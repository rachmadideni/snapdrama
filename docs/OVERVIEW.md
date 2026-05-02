# SnapDrama — Overview & Tech Stack

## Product

AI-native platform. Idea → viral microdrama video. Multi-agent autonomous pipeline. Self-improving content engine.

### Core Pipeline

1. **Story/Planning agent** — narrative arcs, short-form retention
2. **Script agent** — dialogue, hooks, cliffhangers
3. **Critic/Optimizer agent** — score (hook strength, emotion, retention), iterate
4. **Media agent** — script → video (visuals, voice, edit)
5. **Feedback loop** — generate, score, filter, store → compounding dataset

### Key Properties

- Modular prompt orchestration, versioned structured outputs
- Memory: vector + episodic (narrative consistency)
- Hybrid stack: local OSS models + cloud models (cost/scale)
- Output: production-ready video assets

---

## Tech Stack (Node.js Ecosystem)

### Runtime & Language

| Layer | Tech |
|-------|------|
| Runtime | Node.js 20+ LTS |
| Language | TypeScript 5+ |
| Package mgr | npm |
| Monorepo | Turborepo / Nx |

### Backend / API

| Concern | Tech |
|---------|------|
| API framework | Next.js 15 (App Router) or Fastify / NestJS |
| Server actions | Next.js Server Actions |
| Validation | Zod |
| Auth | NextAuth.js / Clerk / Lucia |
| Job queue | BullMQ (Redis) |
| Workflow orchestration | Temporal / Inngest / Trigger.dev |

### Agent Layer

| Concern | Tech |
|---------|------|
| Agent framework | LangChain.js / LangGraph.js / Mastra |
| LLM SDK | `@anthropic-ai/sdk` (Claude), `openai`, `@google/genai` |
| Local models | Ollama (HTTP), llama.cpp bindings |
| Prompt mgmt | Promptfoo / LangSmith / custom registry |
| Structured output | Zod + tool use / JSON schema |
| Tracing | LangSmith / Langfuse / OpenTelemetry |

### Memory / Data

| Concern | Tech |
|---------|------|
| Vector DB | Pinecone / Qdrant / pgvector |
| Episodic / relational | PostgreSQL + Prisma / Drizzle ORM |
| Cache / queue | Redis (Upstash) |
| Object storage | S3 / R2 / Supabase Storage |
| CMS (optional) | Sanity |
| Embeddings | OpenAI `text-embedding-3`, Voyage AI, local via Ollama |

### Media Pipeline

| Concern | Tech |
|---------|------|
| Image gen | Replicate, Fal.ai, Stability SDK, ComfyUI HTTP |
| Voice synth | ElevenLabs SDK, PlayHT, OpenAI TTS |
| Video assembly | FFmpeg (`fluent-ffmpeg`), Remotion (React-based programmatic video) |
| Subtitles | `subtitle` lib, Whisper API |
| Asset processing | Sharp (image), `@ffmpeg/ffmpeg` |

### Frontend

| Concern | Tech |
|---------|------|
| Framework | Next.js 15 + React 19 |
| Styling | Tailwind CSS v4 |
| UI primitives | shadcn/ui + Radix |
| State | Zustand / TanStack Query |
| Forms | React Hook Form + Zod |
| Video preview | HLS.js, Remotion Player |

### Infra / DevOps

| Concern | Tech |
|---------|------|
| Hosting (web) | Vercel / Cloudflare Workers |
| Hosting (workers) | Fly.io / Railway / Render (long-running jobs) |
| GPU inference | Replicate, Modal, RunPod |
| Container | Docker |
| CI/CD | GitHub Actions |
| Monitoring | Sentry, Datadog, Grafana |
| Feature flags | GrowthBook / PostHog |

### Testing

| Type | Tech |
|------|------|
| Unit | Vitest |
| E2E | Playwright |
| LLM eval | Promptfoo, custom critic harness |

---

## Minimal Bootable Slice

```
node 20 + npm
├─ Next.js 15 (web + API routes)
├─ Postgres + Drizzle (episodic memory)
├─ pgvector (semantic memory)
├─ BullMQ + Redis (agent jobs)
├─ @anthropic-ai/sdk (Claude agents)
├─ Remotion + FFmpeg (video render)
├─ ElevenLabs + Replicate (voice + image)
└─ S3 (assets)
```

Start here. Add Temporal/LangGraph when agent graph grow complex.
