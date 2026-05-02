# ADR 005 — worker/ sebagai package terpisah dari web/

**Status:** Accepted
**Tanggal:** 2026-05-01

## Konteks
SnapDrama pipeline berjalan 5–30 menit per title (arc gen + 60 ep beat planning + video assembly).
Next.js API routes punya timeout limit: 10 detik (Vercel free), 5 menit (Vercel pro).

## Keputusan
Pipeline jobs dijalankan di `worker/` package terpisah via **BullMQ + Redis**.
`web/` hanya enqueue job dan polling status — tidak jalankan pipeline secara langsung.

## Alasan
- Timeout: pipeline 5–30 menit tidak mungkin di serverless function
- Horizontal scaling: worker bisa scale independent dari web
- Retry logic: BullMQ handle retry otomatis jika worker crash mid-job
- Progress reporting: `job.updateProgress(percent)` → client bisa poll

## Trade-off yang ditolak
- **Mastra native server** (port 4111): hanya untuk development/Studio, bukan production HTTP server
- **Inngest / Trigger.dev**: managed job queue, tapi tambah dependency eksternal dan biaya
- **Temporal**: powerful tapi overhead setup sangat tinggi untuk POC

## Arsitektur flow
```
web/api/pipeline/start  →  pipelineQueue.add()  →  Redis
worker/                 ←  BullMQ pull job
  → runFullPipeline()   ←  import @snapdrama/mastra-pipeline
  → job.updateProgress()
web/api/pipeline/status →  queue.getJob(jobId).progress
```

## Konsekuensi
- `worker/` harus deploy ke persistent process (Fly.io / Railway / Docker) — BUKAN Vercel
- `worker/` import `@snapdrama/mastra-pipeline` via npm workspace link
- Semua env vars dari `mastra/` juga dibutuhkan di `worker/` process
- Redis wajib running sebelum worker start
