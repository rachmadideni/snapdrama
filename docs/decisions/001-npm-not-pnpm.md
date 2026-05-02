# ADR 001 — npm sebagai package manager

**Status:** Accepted
**Tanggal:** 2026-05-01

## Konteks
Project butuh package manager untuk monorepo workspaces (`web/`, `mastra/`, `worker/`).
OVERVIEW.md awalnya mencatat pnpm.

## Keputusan
Pakai **npm** (bukan pnpm, bukan yarn).

## Alasan
Preferensi tim. npm sudah cukup untuk workspaces npm native.

## Trade-off yang ditolak
- **pnpm**: symlink-based, lebih efisien disk, tapi beda behavior. Tidak dipilih karena preferensi.
- **yarn berry**: fitur lengkap tapi overhead setup tinggi.

## Konsekuensi
- Semua install command: `npm install` (bukan `pnpm install`)
- Semua script: `npm run <script>` (bukan `pnpm <script>`)
- Lockfile: `package-lock.json` (bukan `pnpm-lock.yaml`)
