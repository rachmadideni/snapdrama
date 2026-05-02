# ADR 004 — Cloudflare R2 untuk object storage

**Status:** Accepted
**Tanggal:** 2026-05-01

## Konteks
SnapDrama generate video MP4, audio MP3, subtitle SRT/VTT, dan manifest JSON per title.
Butuh object storage yang murah dan bisa serve file ke end user.

## Keputusan
Pakai **Cloudflare R2** (bukan AWS S3, bukan Supabase Storage).

## Alasan
- **Zero egress fees** — S3 charge $0.09/GB keluar. Video series bisa puluhan GB. R2 = $0 egress.
- S3-compatible API — AWS SDK v3 bisa langsung dipakai, cukup ganti endpoint
- Free tier: 10GB storage + 1M write ops + 10M read ops/bulan — cukup untuk POC
- Cloudflare CDN otomatis (public bucket)

## Trade-off yang ditolak
- **AWS S3**: mature, ekosistem besar, tapi egress mahal untuk media-heavy use case
- **Supabase Storage**: built-in dengan auth, tapi limit storage lebih kecil dan ekosistem lebih terbatas
- **Vercel Blob**: terintegrasi dengan Vercel tapi mahal untuk volume besar

## Konsekuensi
- R2 client di `mastra/tools/media-agents.ts` — `uploadToR2()` helper
- Env vars: `CF_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_PUBLIC_URL`
- Public URL format: `https://pub-<token>.r2.dev/<key>` atau custom domain via Cloudflare
- Skill `cloudflare` sudah terinstall di root `.agents/skills/`
