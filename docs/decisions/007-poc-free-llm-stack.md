# ADR 007 — LLM dan image gen stack untuk POC

**Status:** Accepted
**Tanggal:** 2026-05-01

## Konteks
Pipeline butuh LLM calls (arc gen, dialogue, critic) dan image gen (beat frames).
Anthropic Claude = produksi ideal tapi berbayar. Butuh opsi gratis/murah untuk dev + POC.

## Keputusan
**POC stack (gratis):**
- LLM planning/scripting: `google/gemini-2.0-flash` (free tier, 15 RPM)
- LLM fast tasks: `groq/llama-3.3-70b-versatile` (free tier, 30 RPM)
- Image gen: `fal-ai/flux/schnell` via Fal.ai (free tier 10k steps/hari)
- Voice: ElevenLabs free tier (10k chars/bulan)

**Produksi target:**
- LLM arc/creative: `anthropic/claude-sonnet-4-6`
- LLM critic: `anthropic/claude-opus-4-7`
- LLM cheap: `anthropic/claude-haiku-4-5-20251001`
- Image gen: `fal-ai/flux-pro/v1.1` (~$0.005/image)

## Cara swap model
Di `mastra/agents/*.ts`, ganti string model saja:
```typescript
// POC
model: "google/gemini-2.0-flash"

// Produksi
model: "anthropic/claude-sonnet-4-6"
```
Mastra model router handle sisanya.

## Estimasi biaya POC (1 title, 5 ep)
- LLM: $0 (Gemini + Groq free tier)
- Image: $0 (Fal.ai free tier ~30 frames)
- Voice: $0 (ElevenLabs 10k chars)
- Storage: $0 (R2 free tier)

## Konsekuensi
- Free tier ada rate limit — jangan parallel terlalu agresif saat dev
- Swap ke Anthropic sebelum produksi untuk kualitas optimal
