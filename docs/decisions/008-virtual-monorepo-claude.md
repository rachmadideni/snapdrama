# ADR 008 — Virtual monorepo pattern untuk Claude context

**Status:** Accepted
**Tanggal:** 2026-05-01

## Konteks
Claude Code kehilangan context saat berpindah folder atau memulai sesi baru.
Tanpa context, Claude tidak tahu arsitektur, konvensi, atau hubungan antar package.

## Keputusan
Implementasi **virtual monorepo pattern** via CLAUDE.md files bertingkat:
- Root `CLAUDE.md` — system map global (selalu dibaca)
- `mastra/CLAUDE.md` — context pipeline (dibaca saat kerja di `mastra/`)
- `worker/CLAUDE.md` — context worker (dibaca saat kerja di `worker/`)
- `web/CLAUDE.md` — context frontend (dibaca saat kerja di `web/`)

## Alasan
Referensi: https://medium.com/devops-ai/the-virtual-monorepo-pattern-how-i-gave-claude-code-full-system-context-across-35-repos-43b310c97db8

Claude Code membaca CLAUDE.md dari working directory ke atas (root).
Dengan ini Claude selalu punya full context tanpa user perlu jelaskan ulang.

## Trade-off yang ditolak
- **Hanya README.md**: Claude tidak secara khusus prioritaskan README
- **Tidak ada context file**: Claude sering "lupa" konvensi antar sesi

## Struktur
```
snapdrama/
├── CLAUDE.md           ← selalu dibaca: packages, data flow, env vars, konvensi
├── mastra/CLAUDE.md    ← 4 workflows, model routing, schema location, scripts
├── worker/CLAUDE.md    ← queue names, job types, deploy notes
└── web/CLAUDE.md       ← (dibuat saat web/ di-setup)
```

## Konsekuensi
- CLAUDE.md harus diupdate saat ada perubahan arsitektur signifikan
- ADR ini (docs/decisions/) adalah sumber "kenapa" — CLAUDE.md adalah sumber "apa dan bagaimana"
