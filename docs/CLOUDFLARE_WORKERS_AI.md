# Cloudflare Workers AI — SnapDrama Integration Guide

## Overview

Cloudflare Workers AI provides 50+ pre-trained AI models running on Cloudflare's GPU network, accessible via a REST API or native Worker binding. SnapDrama calls Workers AI over **REST from Node.js** (same pattern as the existing image provider).

**Why Workers AI fits SnapDrama:**
- Same CF account already used for R2 storage — no new credentials infrastructure
- `CF_ACCOUNT_ID` and `CF_AI_TOKEN` already defined in `.env.example`
- Pay-per-neuron billing with a free tier of **10,000 neurons/day**
- OpenAI-compatible chat endpoint — drop-in swap for the LLM provider via `@ai-sdk/openai-compatible`

**Base REST URL:**
```
https://api.cloudflare.com/client/v4/accounts/{CF_ACCOUNT_ID}/ai/run/{model-id}
```

**OpenAI-compatible chat URL:**
```
https://api.cloudflare.com/client/v4/accounts/{CF_ACCOUNT_ID}/ai/v1
```

---

## Current Integration Status

### Already Wired (Image)

| Config Key | Default Value | Description |
|---|---|---|
| `IMAGE_PROVIDER` | `byteplus` | Set to `cloudflare` to switch |
| `CF_T2I_MODEL` | `@cf/black-forest-labs/flux-1-schnell` | Text-to-image |
| `CF_I2I_MODEL` | `@cf/runwayml/stable-diffusion-v1-5-img2img` | Image-to-image |

Switch image provider:
```sql
UPDATE model_configs SET value = 'cloudflare' WHERE key = 'IMAGE_PROVIDER';
```

Provider code: [mastra/lib/providers/image/cloudflare-image.ts](../mastra/lib/providers/image/cloudflare-image.ts)
Router code: [mastra/lib/providers/image/router.ts](../mastra/lib/providers/image/router.ts)

### Not Yet Integrated

| Category | Status |
|---|---|
| LLM (text generation, scoring, fast) | Needs new provider + router + migration |
| Embeddings (pgvector semantic search) | Needs new provider + migration |
| TTS (voice synthesis) | Needs new provider + router + migration |

---

## Model Catalog

> Model IDs listed here are for reference. The **`ai_models` DB table is the source of truth** — always check it for the current enabled list and exact names.

### LLM — Text Generation

| Model ID | Label | Tag | Best For |
|---|---|---|---|
| `@cf/meta/llama-4-scout-17b-16e-instruct` | Llama 4 Scout 17B | Pro | Arc generation, dialogue writing, scene design |
| `@cf/meta/llama-3.3-70b-instruct-fp8-fast` | Llama 3.3 70B FP8 | Pro | Critic scoring, retention modeling |
| `@cf/meta/llama-3.1-8b-instruct` | Llama 3.1 8B | Fast | Beat planning, subtitle gen, classification |
| `@cf/deepseek-ai/deepseek-r1-distill-qwen-32b` | DeepSeek R1 32B | Pro | Chain-of-thought reasoning tasks |
| `@cf/qwen/qwen3-30b-a3b-fp8-fast` | Qwen3 30B | Fast | Multilingual, fast throughput |

### Image Generation

| Model ID | Label | Tag | Best For |
|---|---|---|---|
| `@cf/black-forest-labs/flux-1-schnell` | Flux 1 Schnell | Fast | Scene images, fast iteration |
| `@cf/stabilityai/stable-diffusion-xl-base-1.0` | SDXL Base 1.0 | T2I | HD portrait and scene renders |
| `@cf/runwayml/stable-diffusion-v1-5-img2img` | SD 1.5 img2img | I2I | Character ref consistency |
| `@cf/lykon/dreamshaper-8-lcm` | DreamShaper 8 LCM | Fast | Stylized art, fast LCM steps |

### Embeddings

| Model ID | Label | Tag | Dimensions | Best For |
|---|---|---|---|---|
| `@cf/baai/bge-large-en-v1.5` | BGE Large EN | High | 1024 | Semantic search, RAG |
| `@cf/baai/bge-base-en-v1.5` | BGE Base EN | Mid | 768 | Balanced cost/quality |
| `@cf/baai/bge-small-en-v1.5` | BGE Small EN | Fast | 384 | High-volume bulk indexing |

### Text-to-Speech

| Model ID | Label | Tag | Language |
|---|---|---|---|
| `@cf/openai/aura-2-en` | Aura 2 English | Pro | English |
| `@cf/openai/aura-2-es` | Aura 2 Spanish | Pro | Spanish |
| `@cf/myshell-ai/melotts` | MeloTTS | Fast | Multilingual |

---

## REST API Pattern (Node.js)

The existing `CloudflareImageProvider` in [cloudflare-image.ts](../mastra/lib/providers/image/cloudflare-image.ts) shows the pattern. Extract to a shared helper to avoid duplication:

### Step 1 — Create shared helper

**File:** `mastra/lib/providers/cloudflare/cf-ai.ts`

```typescript
const CF_BASE = `https://api.cloudflare.com/client/v4/accounts/${process.env.CF_ACCOUNT_ID}/ai/run`;

/** JSON response (LLM, embeddings). */
export async function cfAiRun<T>(model: string, body: unknown): Promise<T> {
  const res = await fetch(`${CF_BASE}/${encodeURIComponent(model)}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.CF_AI_TOKEN ?? ""}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { success: boolean; result: T; errors: unknown[] };
  if (!json.success) throw new Error(`CF AI error for ${model}: ${JSON.stringify(json.errors)}`);
  return json.result;
}

/** Binary response (images, TTS audio). */
export async function cfAiRunBinary(model: string, body: unknown): Promise<ArrayBuffer> {
  const res = await fetch(`${CF_BASE}/${encodeURIComponent(model)}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.CF_AI_TOKEN ?? ""}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`CF AI binary error ${res.status} for ${model}: ${text}`);
  }
  return res.arrayBuffer();
}
```

---

## LLM Integration (Step-by-Step)

CF Workers AI exposes an **OpenAI-compatible `/chat/completions` endpoint**, so `@ai-sdk/openai-compatible` works as a drop-in replacement for BytePlus Ark.

### Step 1 — Create CF LLM provider

**File:** `mastra/lib/providers/llm/cloudflare-llm.ts`

```typescript
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

const cfLlm = createOpenAICompatible({
  name: "cloudflare",
  baseURL: `https://api.cloudflare.com/client/v4/accounts/${process.env.CF_ACCOUNT_ID}/ai/v1`,
  headers: { Authorization: `Bearer ${process.env.CF_AI_TOKEN ?? ""}` },
});

export const cfGenerationModel = cfLlm(
  process.env.CF_LLM_GENERATION_MODEL ?? "@cf/meta/llama-4-scout-17b-16e-instruct"
);
export const cfScoringModel = cfLlm(
  process.env.CF_LLM_SCORING_MODEL ?? "@cf/meta/llama-3.3-70b-instruct-fp8-fast"
);
export const cfFastModel = cfLlm(
  process.env.CF_LLM_FAST_MODEL ?? "@cf/meta/llama-3.1-8b-instruct"
);
```

### Step 2 — Create LLM router

**File:** `mastra/lib/providers/llm/router.ts`

```typescript
import { scoringModel as bpScoring, generationModel as bpGeneration, fastModel as bpFast }
  from "./byteplus-ark.js";
import { cfScoringModel, cfGenerationModel, cfFastModel }
  from "./cloudflare-llm.js";

const provider = (process.env.LLM_PROVIDER ?? "byteplus").trim().toLowerCase();
const isCF = provider === "cloudflare" || provider === "cf";

export const scoringModel    = isCF ? cfScoringModel    : bpScoring;
export const generationModel = isCF ? cfGenerationModel : bpGeneration;
export const fastModel       = isCF ? cfFastModel       : bpFast;
```

### Step 3 — Update models.ts

**File:** `mastra/lib/models.ts`

Change import from `./providers/llm/byteplus-ark.js` to `./providers/llm/router.js`:

```typescript
// Before
export { scoringModel, generationModel, fastModel } from "./providers/llm/byteplus-ark.js";

// After
export { scoringModel, generationModel, fastModel } from "./providers/llm/router.js";
```

### Step 4 — Add DB rows (new migration)

**File:** `web/drizzle/0008_cf_llm_models.sql`

```sql
-- model_configs: runtime keys
INSERT INTO model_configs (key, value, label, category, description) VALUES
('LLM_PROVIDER',            'byteplus',                                 'LLM Provider',          'llm', 'byteplus | cloudflare'),
('CF_LLM_GENERATION_MODEL', '@cf/meta/llama-4-scout-17b-16e-instruct',  'CF Generation Model',   'llm', 'CF Workers AI model for arc + dialogue generation'),
('CF_LLM_SCORING_MODEL',    '@cf/meta/llama-3.3-70b-instruct-fp8-fast', 'CF Scoring Model',      'llm', 'CF Workers AI model for critic scoring'),
('CF_LLM_FAST_MODEL',       '@cf/meta/llama-3.1-8b-instruct',           'CF Fast Model',         'llm', 'CF Workers AI model for quick tasks')
ON CONFLICT (key) DO NOTHING;

-- ai_models: catalog for UI dropdowns
INSERT INTO ai_models (name, label, category, tag, provider) VALUES
('@cf/meta/llama-4-scout-17b-16e-instruct',   'Llama 4 Scout 17B',   'llm', 'Pro',  'cloudflare'),
('@cf/meta/llama-3.3-70b-instruct-fp8-fast',  'Llama 3.3 70B FP8',   'llm', 'Pro',  'cloudflare'),
('@cf/meta/llama-3.1-8b-instruct',            'Llama 3.1 8B',        'llm', 'Fast', 'cloudflare'),
('@cf/deepseek-ai/deepseek-r1-distill-qwen-32b', 'DeepSeek R1 32B',  'llm', 'Pro',  'cloudflare'),
('@cf/qwen/qwen3-30b-a3b-fp8-fast',           'Qwen3 30B',           'llm', 'Fast', 'cloudflare')
ON CONFLICT (name) DO NOTHING;
```

### Step 5 — Switch to CF LLM

```sql
UPDATE model_configs SET value = 'cloudflare' WHERE key = 'LLM_PROVIDER';
```

Worker reloads model configs at next restart. No code redeploy needed.

---

## Embeddings Integration (Step-by-Step)

Used for pgvector semantic memory: winning hooks, trope clichés, voice patterns, dataset signals.
These are currently stubbed as `// TODO` in `mastra/tools/critic-optimizer.ts` (`signalStoreTool`) and `mastra/tools/story-planning.ts` (`memoryLookupTool`).

### Step 1 — Create embeddings provider

**File:** `mastra/lib/providers/cloudflare/cf-embeddings.ts`

```typescript
import { cfAiRun } from "./cf-ai.js";

const EMBED_MODEL = process.env.CF_EMBEDDING_MODEL ?? "@cf/baai/bge-large-en-v1.5";

/** Returns one 1024-dim vector per input text (bge-large). */
export async function embed(texts: string[]): Promise<number[][]> {
  const result = await cfAiRun<{ data: number[][] }>(EMBED_MODEL, { text: texts });
  return result.data;
}

/** Convenience wrapper for a single text. */
export async function embedOne(text: string): Promise<number[]> {
  const [vec] = await embed([text]);
  return vec;
}
```

### Step 2 — Add DB rows (same or separate migration)

```sql
INSERT INTO model_configs (key, value, label, category, description) VALUES
('CF_EMBEDDING_MODEL', '@cf/baai/bge-large-en-v1.5', 'CF Embedding Model', 'llm', 'Used for pgvector semantic search')
ON CONFLICT (key) DO NOTHING;

INSERT INTO ai_models (name, label, category, tag, provider) VALUES
('@cf/baai/bge-large-en-v1.5', 'BGE Large EN v1.5', 'llm', 'Embed', 'cloudflare'),
('@cf/baai/bge-base-en-v1.5',  'BGE Base EN v1.5',  'llm', 'Embed', 'cloudflare'),
('@cf/baai/bge-small-en-v1.5', 'BGE Small EN v1.5', 'llm', 'Embed', 'cloudflare')
ON CONFLICT (name) DO NOTHING;
```

### Step 3 — Wire into pgvector tools

In `mastra/tools/critic-optimizer.ts`, replace the `signalStoreTool` stub:

```typescript
import { embedOne } from "../lib/providers/cloudflare/cf-embeddings.js";

// Inside signalStoreTool.execute:
const vector = await embedOne(signal.text);
await db.insert(memorySignals).values({ embedding: vector, ...signal });
```

In `mastra/tools/story-planning.ts`, replace the `memoryLookupTool` stub:

```typescript
import { embedOne } from "../lib/providers/cloudflare/cf-embeddings.js";

// Inside memoryLookupTool.execute:
const queryVec = await embedOne(input.query);
const results = await db.select()
  .from(memorySignals)
  .orderBy(sql`embedding <=> ${JSON.stringify(queryVec)}::vector`)
  .limit(5);
```

> pgvector column must be `vector(1024)` for BGE Large. Adjust DDL if using smaller model.

---

## TTS Integration (Step-by-Step)

CF Aura TTS models return raw **binary audio** (MP3/WAV). Same pattern as image binary upload to R2.

### Step 1 — Create CF TTS provider

**File:** `mastra/lib/providers/tts/cloudflare-tts.ts`

```typescript
import { cfAiRunBinary } from "../cloudflare/cf-ai.js";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";

const r2 = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.CF_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId:     process.env.R2_ACCESS_KEY_ID     ?? "",
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
  },
});

const TTS_MODEL = process.env.CF_TTS_MODEL ?? "@cf/openai/aura-2-en";

export async function synthesizeCF(text: string, voiceId?: string): Promise<{ url: string; costUsd: number }> {
  const body: Record<string, unknown> = { text };
  if (voiceId) body.voice = voiceId;

  const audio = await cfAiRunBinary(TTS_MODEL, body);
  const key = `audio/cf-tts-${randomUUID()}.mp3`;

  await r2.send(new PutObjectCommand({
    Bucket:      process.env.R2_BUCKET ?? "snapdrama-assets",
    Key:         key,
    Body:        Buffer.from(audio),
    ContentType: "audio/mpeg",
  }));

  return {
    url:     `${process.env.R2_PUBLIC_URL ?? ""}/${key}`,
    costUsd: 0.001,
  };
}
```

### Step 2 — Create TTS router

**File:** `mastra/lib/providers/tts/router.ts`

```typescript
import { synthesizeElevenLabs } from "./elevenlabs-tts.js";
import { synthesizeCF }         from "./cloudflare-tts.js";

const provider = (process.env.TTS_PROVIDER ?? "elevenlabs").trim().toLowerCase();

export async function synthesize(
  text: string,
  voiceId?: string
): Promise<{ url: string; costUsd: number }> {
  if (provider === "cloudflare" || provider === "cf") {
    return synthesizeCF(text, voiceId);
  }
  return synthesizeElevenLabs(text, voiceId);
}
```

### Step 3 — Add DB rows

```sql
INSERT INTO model_configs (key, value, label, category, description) VALUES
('TTS_PROVIDER', 'elevenlabs',          'TTS Provider', 'audio', 'elevenlabs | cloudflare'),
('CF_TTS_MODEL', '@cf/openai/aura-2-en', 'CF TTS Model', 'audio', 'CF Workers AI voice model')
ON CONFLICT (key) DO NOTHING;

INSERT INTO ai_models (name, label, category, tag, provider) VALUES
('@cf/openai/aura-2-en',   'Aura 2 English', 'audio', 'TTS', 'cloudflare'),
('@cf/openai/aura-2-es',   'Aura 2 Spanish', 'audio', 'TTS', 'cloudflare'),
('@cf/myshell-ai/melotts', 'MeloTTS',        'audio', 'TTS', 'cloudflare')
ON CONFLICT (name) DO NOTHING;
```

### Step 4 — Switch to CF TTS

```sql
UPDATE model_configs SET value = 'cloudflare' WHERE key = 'TTS_PROVIDER';
```

---

## Required API Token Permissions

`CF_AI_TOKEN` must have **Workers AI — Read** permission.

1. Go to `dash.cloudflare.com/profile/api-tokens`
2. Click **Create Token**
3. Use template **"Workers AI Read"** or manually set:
   - Permission: `Workers AI` → `Read`
   - Account: select your account
4. Set token in `.env`: `CF_AI_TOKEN=<token>`

> If the same token is also used for R2 (`CF_AI_TOKEN` vs `R2_ACCESS_KEY_ID`), note these are different credential types — R2 uses S3-compatible keys, Workers AI uses a Bearer token.

---

## New Environment Variables

Add to `.env.example`:

```bash
# Cloudflare Workers AI (CF_ACCOUNT_ID already defined above)
CF_AI_TOKEN=                          # Workers AI Bearer token

# LLM via CF Workers AI
CF_LLM_GENERATION_MODEL=@cf/meta/llama-4-scout-17b-16e-instruct
CF_LLM_SCORING_MODEL=@cf/meta/llama-3.3-70b-instruct-fp8-fast
CF_LLM_FAST_MODEL=@cf/meta/llama-3.1-8b-instruct

# Embeddings (pgvector)
CF_EMBEDDING_MODEL=@cf/baai/bge-large-en-v1.5

# TTS via CF Workers AI
CF_TTS_MODEL=@cf/openai/aura-2-en
```

> All model name values should match rows in the `ai_models` table.

---

## Provider Switch Summary

| Feature | Env Key | Default | CF Value |
|---|---|---|---|
| Image generation | `IMAGE_PROVIDER` | `byteplus` | `cloudflare` |
| LLM | `LLM_PROVIDER` | `byteplus` | `cloudflare` |
| TTS | `TTS_PROVIDER` | `elevenlabs` | `cloudflare` |
| Embeddings | _(always CF)_ | — | — |

All switches are hot-reload via `model_configs` DB table — no code redeploy needed. Worker reads them at startup via `loadModelConfigs()`.

---

## Pricing & Free Tier

| Model Type | Free Daily | Est. Cost After Free Tier |
|---|---|---|
| LLM 8B (Llama 3.1 8B) | ~200 requests | ~$0.001 / 1K tokens |
| LLM 70B (Llama 3.3 70B) | ~50 requests | ~$0.005 / 1K tokens |
| Image (Flux Schnell) | ~10 images | ~$0.001 / image |
| Image (SDXL) | ~5 images | ~$0.002 / image |
| Embeddings (BGE Large) | ~2000 requests | ~$0.00001 / request |
| TTS (Aura 2) | ~100 requests | ~$0.001 / request |
| **All combined** | **10,000 neurons/day** | **Pay per neuron after** |

Monitor usage: `dash.cloudflare.com` → Workers & Pages → Workers AI → Analytics

---

## Troubleshooting

| Error | Cause | Fix |
|---|---|---|
| `7502 model not found` | Wrong model ID | Check exact ID in `ai_models` table |
| `7504 input validation` | Wrong request body shape | Verify body schema matches model docs |
| `7505 rate limited` | Neurons exhausted | Wait for daily reset or upgrade plan |
| `7506 context exceeded` | Input too long | Reduce prompt length below model limit |
| `HTTP 403` | Bad token | Check `CF_AI_TOKEN` has Workers AI Read permission |
| `HTTP 400` | Missing account ID | Verify `CF_ACCOUNT_ID` set correctly |

---

## Files Reference

| File | Purpose |
|---|---|
| [mastra/lib/providers/image/cloudflare-image.ts](../mastra/lib/providers/image/cloudflare-image.ts) | Existing CF image provider (REST pattern to replicate) |
| [mastra/lib/providers/image/router.ts](../mastra/lib/providers/image/router.ts) | Existing router pattern to replicate for LLM + TTS |
| [mastra/lib/providers/llm/byteplus-ark.ts](../mastra/lib/providers/llm/byteplus-ark.ts) | Current LLM provider (to sit alongside CF) |
| [mastra/lib/models.ts](../mastra/lib/models.ts) | Central re-export — update to use routers |
| [packages/db/src/schema.ts](../packages/db/src/schema.ts) | `ai_models` + `model_configs` table definitions |
| [worker/src/db.ts](../worker/src/db.ts) | `loadModelConfigs()` — loads DB into process.env |
