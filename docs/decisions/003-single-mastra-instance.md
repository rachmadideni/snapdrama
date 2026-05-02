# ADR 003 — Satu Mastra instance, satu package

**Status:** Accepted
**Tanggal:** 2026-05-01

## Konteks
Pipeline SnapDrama punya 4 stage dengan 17 agent. Bisa diorganisasi sebagai:
- (A) Satu package, satu `Mastra` instance — semua stage dalam satu `mastra/`
- (B) Monorepo workspaces — `@snapdrama/story-planning`, `@snapdrama/script-generation`, dst.

## Keputusan
**Opsi A** — satu package `@snapdrama/mastra-pipeline`, satu `Mastra` instance di `mastra/index.ts`.

## Alasan
- POC stage: overhead setup multi-package tidak worth it
- Cross-stage schema imports langsung (satu `schemas.ts`) tanpa publish ke npm
- Satu `npm run dev` buka semua workflow di Mastra Studio
- Satu `npm install` untuk semua pipeline deps

## Trade-off yang ditolak
- **Monorepo per-stage**: independen deploy/scale per stage. Ditolak karena hanya Media Agents yang butuh infra berbeda (GPU/long-running) — sisanya bisa share process.

## Konsekuensi
- Semua schemas di satu file: `mastra/schemas.ts`
- Semua agents, tools, workflows diregister ke satu `Mastra` instance di `mastra/index.ts`
- Jika butuh scale Media Agents terpisah nanti: refactor `mediaAgentsWorkflow` keluar ke package sendiri — tapi tunda sampai ada kebutuhan nyata
