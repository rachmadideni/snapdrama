# SnapDrama — Product Requirements Document

**Status:** Draft v0.1
**Owner:** SnapDrama Team
**Last updated:** 2026-05-01

---

## 1. Summary

SnapDrama = AI-native microdrama factory. Logline → 60-episode 9:16 vertical video series, fully autonomous. Multi-agent pipeline: Story → Script → Critic → Media. Self-improving via feedback loop on retention scores.

## 2. Problem

Microdrama platforms (ReelShort, DramaBox, Goodshort) ship 50–200 episodes/title at $100k–$300k production cost. Bottleneck: writers, voice talent, edit. Output ceiling capped by human throughput. No closed-loop retention learning.

## 3. Goals

- **G1**: Logline → renderable beat sheets in <5 min (no human in loop)
- **G2**: Logline → 60-episode rendered series in <24h, <$200/title cloud cost
- **G3**: Critic score predicts top-quartile retention with ≥0.65 Spearman correlation vs. live data
- **G4**: Each new title raises baseline critic score (compounding dataset)
- **G5**: Operator can steer any agent mid-run via chat/edit (not blocking)

## 4. Non-goals (v1)

- Live-action footage. AI visuals only.
- Long-form (>5 min/ep). Microdrama format only.
- Distribution/CMS publishing. Render → S3 + manifest only.
- Real-time generation (<10s). Async batch.

## 5. Users

| Persona | Need |
|---------|------|
| Studio operator | Spin up new title from logline, monitor pipeline, override low-score eps |
| Showrunner | Edit arc + beats, regenerate scoped sections, lock canon |
| Platform PM | Analytics, A/B variant runs, dataset health |
| Engineer | Add new agent, swap models, tune prompts, view traces |

## 6. Scope — Core Pipeline

### 6.1 Story/Planning Agents (this PRD focus)

Input: brief (logline, genre, tone, audience, lang, episodes, length, format, hook flags, references).
Output: locked **Story Bible** = `{title, theme, characters, locations, arc, episodes[], beatSheets[]}` + critic scores.

Sub-agents:
- **ArcGenerator** — 3-act structure, retention curve mapping, episode list (title + 1-line synopsis per ep)
- **EpisodeBeatPlanner** — per-ep beat sheet (HOOK/SETUP/RISE/TURN/PEAK/CLIFF + timecodes)
- **ContinuityChecker** — char trait drift, location consistency, hook-lands-<8s rule
- **CriticPlanner** — score (hook strength, emotion, retention pred, trope freshness, overall)

Loop: generate → score → if overall < threshold AND iter < N → patch flagged sections → re-score. Persist final Bible.

### 6.2 Script Agents (next phase, scoped separately)
### 6.3 Critic/Optimizer Agents (cross-cuts all stages)
### 6.4 Media Agents (Remotion + ElevenLabs + Replicate)
### 6.5 Feedback Loop (retention telemetry → embeddings → memory)

## 7. Functional Requirements (Story/Planning slice)

| ID | Req |
|----|-----|
| FR-1 | Accept brief via Zod-validated form. Reject malformed. |
| FR-2 | Stream agent thoughts (SSE) for arc gen. p95 first-token <2s. |
| FR-3 | Structured output: arc conforms to `ArcSchema`. Validation failure → retry max 2x → fail loud. |
| FR-4 | Per-episode beat sheet must hit `HOOK<=8s`, total length within `format.length ± 5%`. |
| FR-5 | Critic returns numeric scores 0–100 per axis + overall. Flagged spans cite ep + beat index. |
| FR-6 | Auto-fix loop: max 3 iterations OR overall ≥75. Whichever first. |
| FR-7 | Persist Bible + every iteration trace. Resumable on crash. |
| FR-8 | Operator can pause, edit JSON, resume from any step. |
| FR-9 | Memory: vector lookup (similar past titles, winning hooks, trope cliché list). Top-5 results injected into agent context. |
| FR-10 | All LLM calls traced (LangSmith/Langfuse). Prompt + output + tokens + latency. |

## 8. Non-functional Requirements

- **Latency**: arc gen <60s p95. Beat sheet (60 eps parallel) <5 min p95.
- **Cost**: <$5/title for planning stage (Claude Haiku for drafts, Sonnet for critic, Opus only for arc).
- **Reliability**: 99% successful brief→Bible. Idempotent retries.
- **Observability**: per-step trace, token cost, score deltas.
- **Safety**: profanity/slur filter on output. Brief moderation on input.

## 9. Tech Stack

- **Orchestration**: Mastra (workflows + agents + tools + memory)
- **LLM**: Anthropic Claude (Opus 4.7 / Sonnet 4.6 / Haiku 4.5) via Mastra model router
- **Storage**: Postgres + Drizzle (Bibles, traces), pgvector (memory), Redis (queue/lock), S3 (snapshots)
- **API**: Next.js 15 App Router + Server Actions
- **Frontend**: React 19 + Tailwind v4 + shadcn/ui (mockups in `MOCKUP_STORY_AGENT.md`)
- **Eval**: Promptfoo + custom critic harness
- **Tracing**: Langfuse / OpenTelemetry

## 10. Data Model (planning slice)

```
Project { id, brief, status, createdAt }
Bible { id, projectId, version, title, theme, characters[], locations[], arc, episodes[], beatSheets[] }
ArcIteration { id, bibleId, iter, scores, flags[], patch, agentTrace }
MemoryHit { id, bibleId, kind, sourceId, score, snippet }
```

## 11. Metrics & Eval

| Metric | Target |
|--------|--------|
| Brief→Bible success rate | ≥99% |
| Avg overall critic score (post-loop) | ≥80 |
| Critic↔retention Spearman | ≥0.65 |
| Median planning cost | <$5 |
| Median planning wall-clock | <5 min |
| Operator override rate (v1 → v3) | 40% → 10% |

## 12. Milestones

| M | Deliverable | Date |
|---|-------------|------|
| M0 | Brief schema + Mastra workflow scaffolding | 2026-05-15 |
| M1 | ArcGenerator + structured output + streaming | 2026-05-29 |
| M2 | EpisodeBeatPlanner (parallel 60-ep) | 2026-06-12 |
| M3 | CriticPlanner + auto-fix loop (`.dountil`) | 2026-06-26 |
| M4 | Memory hits + continuity checker | 2026-07-10 |
| M5 | Operator UI (mockup → React) | 2026-07-31 |
| M6 | E2E: 3 pilot titles, retention A/B vs human-written | 2026-08-31 |

## 13. Risks

| Risk | Mitigation |
|------|-----------|
| Critic↔retention correlation weak | Bootstrap with 50 hand-labeled titles; iterate scoring rubric |
| LLM JSON drift breaks pipeline | Zod + retry + fallback to Sonnet on failure |
| Trope-collapse (all stories same) | Trope freshness penalty + memory diversity injection |
| Cost spike on Opus | Route arc-gen to Sonnet by default; Opus only on operator request |
| Cliché detection low recall | Curated cliché vector index, refresh weekly |

## 14. Open Questions

1. Single Bible per project, or fork-on-edit (git-style)?
2. Memory tenancy — global cliché index, per-org winning-hooks index?
3. Operator-edit during streaming — checkpoint every N tokens, or only between steps?
4. Long-running workflow runtime — Mastra native, or wrap in Inngest/Temporal?

---

## Appendix A — Pipeline diagram (Story/Planning slice)

```
brief
  │
  ▼
[validateBrief]
  │
  ▼
[memoryLookup] ──── pgvector
  │
  ▼
┌─ doUntil (overall ≥ 75 OR iter ≥ 3) ──────────────┐
│                                                   │
│   [arcGenerator]   ─── Claude Sonnet              │
│        │                                          │
│        ▼                                          │
│   [parallel: beatPlanner × N episodes] ── Haiku   │
│        │                                          │
│        ▼                                          │
│   [continuityChecker]                             │
│        │                                          │
│        ▼                                          │
│   [criticPlanner]  ─── Claude Opus                │
│        │                                          │
│        ▼                                          │
│   [patcher] (if score < 75)                       │
└───────────────────────────────────────────────────┘
  │
  ▼
[persistBible]
  │
  ▼
Story Bible → Script Agent (next stage)
```

See `examples/mastra/story-planning/` for runnable Mastra implementation.

---

## Appendix B — Glossary (istilah cerita & teknis)

Daftar istilah yang dipakai di PRD ini, beserta arti singkat dan contoh konkret dari proyek SnapDrama.

### Istilah cerita / produksi konten

| Istilah | Arti | Contoh |
|---------|------|--------|
| **Logline** | Ringkasan cerita 1–2 kalimat yang berisi tokoh utama, konflik, dan taruhan. Dipakai produser untuk menilai cepat apakah cerita layak diproduksi. | "Billionaire CEO secretly marries the maid he humiliated 5 years ago for revenge — but she has her own plan." |
| **Genre** | Kategori cerita berdasarkan konvensi tema dan emosi. | `romance`, `revenge`, `mystery`, `thriller`, `comedy`, `fantasy`. Microdrama mayoritas = romance + revenge. |
| **Tone** | Mood / nada penyajian cerita. Beda dari genre — genre = "apa", tone = "rasa". | `dramatic` (serius, intens), `campy` (lebay-sengaja, fun), `dark` (kelam), `uplifting` (positif), `tragic` (sedih). |
| **Audience** | Target penonton: demografi (umur, gender, lokasi). Mempengaruhi pilihan tokoh, konflik, bahasa. | `Female 25-45` → fokus konflik pernikahan, karier, keluarga. `Male 18-30` → action, balas dendam. |
| **Format** | Rasio aspek video. Vertical 9:16 untuk feed mobile (TikTok/Reels), horizontal 16:9 untuk YouTube/TV, 1:1 untuk grid Instagram. | Microdrama hampir selalu `9:16` karena ditonton sambil scroll vertikal di HP. |
| **Episode length** | Durasi per episode dalam detik. Microdrama biasanya 60–120 detik agar pas untuk attention span platform vertikal. | `90s` per episode × 60 episode = total ~90 menit serial. |
| **Hook** | Bagian pembuka episode (5–8 detik pertama) yang langsung tarik perhatian. Penentu apakah penonton scroll lanjut atau swipe pergi. | "Lin bangun, lihat cincin nikah di jarinya, tersedak." |
| **Hook strength** | Skor 0–100 seberapa kuat hook menahan penonton. Dihitung dari kepadatan informasi, intensitas emosi, dan tingkat kejutan dalam 8 detik pertama. | Hook score 92 → top tier. Hook score 60 → lemah, perlu rewrite. |
| **Cliffhanger** | Akhir episode menggantung di momen tegang, memaksa penonton lanjut ke episode berikutnya. | "Telepon berdering: 'Madam, ibu Anda…' " — episode cut, episode 2 buka langsung dari sini. |
| **Plot twist** | Pengungkapan tak terduga yang membalik pemahaman penonton tentang cerita. | Episode 12: ternyata pelayan adalah pewaris asli perusahaan. |
| **Trope** | Pola cerita yang sudah sering dipakai. Bukan negatif sendiri — tapi jika kelewat klise = pengulangan tanpa kebaruan. | Trope: "fake marriage", "amnesia heir", "secret identity CEO". |
| **Trope freshness** | Skor 0–100 seberapa segar logline dibanding cliché index (database trope yang sudah jenuh). Tinggi = jarang dipakai / sudut pandang baru. | Skor 48 → klise, banyak serial sudah pakai. Skor 85 → angle segar. |
| **Cliché** | Trope yang sudah dipakai berlebihan sehingga membosankan. Sistem SnapDrama menyimpan cliché index lewat pgvector untuk dihindari. | "Long-lost heir reveal di episode 1" sudah jadi cliché di microdrama 2024–2026. |
| **Retention curve** | Grafik persentase penonton yang masih nonton di setiap detik / episode. Target microdrama: episode 10 ≥ 60% retensi, episode 30 ≥ 35%. | Drop tajam di ep 30–34 = "midpoint sag" → harus injeksi reveal/betrayal. |
| **Retention prediction** | Skor 0–100 prediksi retention curve sebelum tayang, berbasis pola arc + beat sheet. | Skor 79 → diperkirakan top quartile retensi. |
| **Arc / Narrative arc** | Bentuk lengkung cerita dari awal–tengah–akhir. Tokoh dimulai di kondisi A, lewat konflik, berubah ke kondisi B. | Arc "Married to My Tormentor": dendam → konflik internal → pengampunan → penebusan. |
| **3-act structure** | Pola standar pembagian cerita: Act I (setup/perkenalan), Act II (conflict/eskalasi), Act III (resolution/penyelesaian). Diadopsi dari teori drama Aristoteles. | Act I: ep 1–15 (setup pernikahan). Act II: ep 16–45 (konflik & twist). Act III: ep 46–60 (resolusi). |
| **Beat / Beat sheet** | "Beat" = momen / unit aksi terkecil dalam episode. "Beat sheet" = daftar urut beat dengan timecode. Mirip storyboard tapi berbasis aksi, bukan gambar. | Episode 1 beats: HOOK (0:00–0:08) → SETUP (0:08–0:25) → RISE (0:25–0:50) → TURN (0:50–1:15) → PEAK (1:15–1:25) → CLIFF (1:25–1:30). |
| **Beat kinds** | Tipe beat berdasarkan fungsi naratif. SnapDrama pakai 6 tipe: HOOK, SETUP, RISE, TURN, PEAK, CLIFF. | HOOK = pancing perhatian. SETUP = perkenalan situasi. RISE = naikkan ketegangan. TURN = belokan/reveal. PEAK = klimaks emosi. CLIFF = gantungkan ke episode berikutnya. |
| **Story Bible** | Dokumen master proyek yang mengunci semua keputusan canon: tokoh, lokasi, arc, beat sheet, aturan dunia. Jadi single source of truth untuk semua agen / penulis. | Bible "Married to My Tormentor": title, theme, 3 karakter (Lin, Ren, Mei), 3 lokasi, 60 episode + beat sheet masing-masing. |
| **Canon** | Fakta resmi dunia cerita yang sudah terkunci. Apa pun yang konflik dengan canon = tidak konsisten. | Canon: "Lin berusia 24, sharp, mantan pelayan Ren". Episode yang tampilkan Lin sebagai polos → continuity drift. |
| **Continuity** | Konsistensi detail antar episode (sifat tokoh, lokasi, timeline). Tugas ContinuityChecker. | "Ep 5 Lin tinggal di apartemen, Ep 7 tiba-tiba di mansion tanpa transisi" = continuity break. |
| **Character drift** | Sifat tokoh berubah tanpa alasan naratif (mis. tokoh dingin tiba-tiba pemarah di episode acak). | Ren = "cold, kalkulatif" di bible. Tapi ep 23 dia tiba-tiba meledak emosi tanpa pemicu = drift. |
| **Showrunner** | Eksekutif kreatif yang pegang visi cerita end-to-end. Di SnapDrama = persona user yang edit arc + beat dan kunci canon. | Showrunner override: ubah ep1 hook secara manual karena tidak puas dengan output AI. |
| **Setup / Payoff** | Setup = elemen yang ditanam di awal. Payoff = pembayaran setup tersebut di kemudian hari. Cerita bagus = setup yang dibayar, bukan "muncul tiba-tiba". | Setup ep 1: Lin lihat foto perempuan di ponsel Ren. Payoff ep 12: itu istri pertamanya yang dikabarkan mati. |

### Istilah teknis / engineering

| Istilah | Arti | Contoh |
|---------|------|--------|
| **Logline schema → Brief** | "Brief" di SnapDrama = struktur input lengkap (logline + genre + tone + dst.) yang divalidasi Zod sebelum dikirim ke agen. | Lihat `BriefSchema` di `examples/mastra/story-planning/schemas.ts`. |
| **Zod** | Library TypeScript untuk validasi schema runtime. Sekaligus generate type. | `z.string().min(20)` → validasi string panjang ≥ 20 karakter, otomatis bertipe `string`. |
| **Structured output** | Output LLM yang dipaksa konform ke schema (JSON valid). Anti-drift, anti-halusinasi format. | `agent.generate(prompt, { structuredOutput: { schema: ArcSchema } })` → output langsung sesuai shape Arc. |
| **SSE (Server-Sent Events)** | Protokol HTTP satu arah: server stream event ke client lewat satu koneksi. Pakai untuk stream token agen → UI live preview. | UI screen 2 (mockup) tampilkan "Drafting Act I…" real-time via SSE. |
| **p95 latency** | Latency yang dialami 95% request. 5% sisanya boleh lebih lambat. Lebih realistis dibanding rata-rata. | "p95 first-token <2s" = 95 dari 100 request, token pertama keluar dalam < 2 detik. |
| **pgvector** | Ekstensi Postgres untuk simpan vector embedding + cosine similarity search. Dipakai untuk semantic memory (cari hook serupa, cliché terdekat). | `SELECT * FROM memory ORDER BY embedding <-> $query LIMIT 5` → top 5 hits paling mirip. |
| **Spearman correlation** | Ukuran statistik korelasi rank antara dua variabel (−1 sampai 1). Tidak peka skala, hanya urutan. | "Critic ↔ retention Spearman ≥ 0.65" = jika critic score tinggi, retensi cenderung tinggi (urutan ranking konsisten). |
| **Memory: vector + episodic** | Dua jenis ingatan AI. Vector = semantic search by similarity. Episodic = log historis terstruktur (per project per session). | Vector: "cari winning hook serupa". Episodic: "ingat keputusan ep 3 saat planning ep 4". |
| **Trace** | Catatan lengkap satu eksekusi (prompt, output, token, latency, biaya). Dipakai untuk debug + audit + eval. | Tools: Langfuse, LangSmith, OpenTelemetry. Tiap LLM call → 1 trace. |
| **Cliché vector index** | Database vector berisi embedding logline / hook yang sudah klise. Dipakai untuk skor freshness. | Logline baru → embed → cari nearest neighbor di cliché index. Jarak dekat = skor freshness rendah. |
| **A/B variant run** | Jalankan 2 versi (varian) sekaligus, bandingkan retensi audiens. Pemenang dipakai sebagai signal training. | Variant A: hook revenge. Variant B: hook romance. A menang 18% retention → bobot trope "revenge" di memory naik. |
| **Idempotent retry** | Jika job gagal di tengah dan dijalankan ulang, hasil akhir sama (tidak duplikat / korup). Wajib untuk pipeline async. | Job ep 12 gagal di critic → retry. Tidak generate ulang arc dari awal — pakai snapshot terakhir. |
| **Snapshot / Checkpoint** | Simpan state intermediate workflow agar bisa resume tanpa restart total. | Setelah arc generate sukses, simpan snapshot ke S3. Jika critic crash, resume dari snapshot ini. |
| **9:16 vs 16:9 vs 1:1** | Aspect ratio video. 9:16 = vertical (HP). 16:9 = horizontal (YouTube/TV). 1:1 = square (Instagram feed lama). | SnapDrama default `9:16` (1080×1920 px). |
| **Render manifest** | File metadata hasil render (S3 URL aset, durasi, subtitle, resolusi). Dipakai distribusi tanpa harus inspeksi video. | `{ "ep": 1, "url": "s3://.../ep1.mp4", "duration": 90, "subtitleUrl": "..." }`. |

