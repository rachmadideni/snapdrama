# ADR 002 — Mastra sebagai agent framework

**Status:** Accepted
**Tanggal:** 2026-05-01

## Konteks
SnapDrama butuh framework untuk orchestrate multi-agent pipeline dengan structured output, memory, dan workflow primitives.

## Keputusan
Pakai **Mastra** (`@mastra/core`).

## Alasan
- Built-in workflow primitives: `.then()`, `.dountil()`, `.branch()`, `.parallel()` — cocok untuk pipeline SnapDrama
- Structured output via Zod schema native
- Mastra Studio (`localhost:4111`) untuk debug workflow secara visual
- TypeScript-first, ES2022 modules
- Single `Mastra` instance bisa register semua agents + workflows sekaligus

## Trade-off yang ditolak
- **LangChain.js / LangGraph.js**: mature, komunitas besar, tapi API lebih verbose dan sering berubah
- **Inngest / Trigger.dev**: bagus untuk job orchestration tapi bukan agent framework — tidak punya agent/tool/memory primitives
- **Custom orchestration**: fleksibel tapi bangun dari nol

## Konsekuensi
- Semua agent menggunakan `new Agent({ id, name, model, tools, instructions })`
- Model format: `"provider/model-name"` via Mastra model router
- Mastra bisa obsolete jika API berubah — selalu cek embedded docs via `mastra` skill
