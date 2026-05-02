# ADR 006 — Single git repo (monorepo), npm workspaces

**Status:** Accepted
**Tanggal:** 2026-05-01

## Konteks
Project punya tiga package: `mastra/`, `web/`, `worker/`. Bisa diorganisasi sebagai:
- (A) Satu git repo, npm workspaces
- (B) Repo terpisah per package

## Keputusan
**Satu git repo** di root `snapdrama/`, npm workspaces `["web", "mastra", "worker"]`.

## Alasan
- Commit lintas package atomic — satu PR cover semua perubahan
- Import type langsung antar package via workspace link tanpa publish ke npm
- Satu `npm install` dari root install semua deps
- CI/CD satu pipeline, bisa filter per folder yang berubah

## Trade-off yang ditolak
- **Repo terpisah per package**: worth it jika tim berbeda pegang package berbeda dengan akses kontrol berbeda. Tidak relevan untuk sekarang.

## Struktur workspace
```
snapdrama/                ← satu .git/ di sini
├── package.json          ← { "workspaces": ["web", "mastra", "worker"] }
├── mastra/               ← @snapdrama/mastra-pipeline
├── web/                  ← @snapdrama/web (Next.js)
└── worker/               ← @snapdrama/worker (BullMQ)
```

## Kapan perlu split?
Jika tim beda yang pegang `web/` vs `mastra/` dan butuh akses kontrol berbeda.
Untuk sekarang — tidak perlu.
