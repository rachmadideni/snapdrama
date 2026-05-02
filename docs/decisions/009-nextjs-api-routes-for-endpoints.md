# ADR 009 — Next.js App Router routes untuk API endpoints

**Status:** Accepted
**Tanggal:** 2026-05-01

## Konteks
Pipeline Mastra perlu di-trigger dari frontend. Butuh HTTP endpoints untuk:
- Enqueue pipeline job ke BullMQ
- Poll job progress
- SSE stream agent thoughts

## Keputusan
Pakai **Next.js App Router API routes** di `web/app/api/`.
Tidak membuat package `api/` terpisah.

## Struktur
```
web/app/api/
├── pipeline/
│   ├── start/route.ts    → POST: terima Brief, enqueue BullMQ, return { jobId }
│   └── status/route.ts   → GET: poll progress dari Redis/BullMQ
└── stream/route.ts       → GET: SSE stream agent thoughts
```

## Alasan
- Sudah ada di stack — tidak perlu package baru
- Endpoint ini hanya enqueue + query status (cepat, aman dari timeout serverless)
- Pipeline berat tetap di `worker/` (BullMQ) — bukan di Next.js handler

## Trade-off yang ditolak
- **Hono**: type-safe RPC bagus tapi tambah package `api/` baru — overhead tidak worth it sekarang
- **Mastra built-in server (:4111)**: hanya untuk dev/Studio, bukan production
- **Fastify**: terlalu berat untuk kebutuhan ini

## Kapan perlu berubah?
Jika `api/` perlu deploy terpisah dari `web/` (misal `api/` ke Cloudflare Workers, `web/` ke Vercel) → migrate ke Hono waktu itu.
