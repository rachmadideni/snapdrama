# 04 — Provider Adapters

## Why Adapters Are Mandatory

Inference providers fail in production:

| Failure mode | Frequency | Impact |
|--------------|-----------|--------|
| Account banned (e.g. ndstudio incident) | Once per project lifetime | Total halt |
| Rate limit / quota exhaustion | Weekly | Stage halt |
| Pricing change | Quarterly | Margin collapse |
| Model deprecation | Quarterly | Output drift |
| Service outage | Monthly | Hours of downtime |
| Quality regression | Monthly | Subtle, cumulative |

**Without adapters:** any of these = full pipeline rewrite.
**With adapters:** swap config + new adapter impl = back online in hours.

---

## Adapter Interface (Per Domain)

### LLM Adapter

```typescript
// mastra/lib/providers/llm.ts
interface LLMProvider {
  id: string  // 'byteplus-ark' | 'anthropic' | 'ollama'
  name: string
  models: { id: string, contextWindow: number, costPer1kTokens: { input, output } }[]

  generate(req: {
    model: string
    messages: ChatMessage[]
    schema?: ZodSchema  // for structured output
    temperature?: number
    maxTokens?: number
    timeoutMs?: number
  }): Promise<{
    content: string
    parsed?: unknown  // if schema provided
    usage: { inputTokens, outputTokens, costUsd }
    finishReason: 'stop' | 'length' | 'error'
    raw?: unknown  // provider-specific extras (e.g. reasoning_content)
  }>

  healthCheck(): Promise<{ ok: boolean, latencyMs: number }>
}
```

### Image Provider

```typescript
interface ImageProvider {
  id: string
  capabilities: {
    textToImage: boolean
    imageToImage: boolean
    upscale: boolean
    skinEnhance: boolean
    gridGeneration: boolean
  }

  generateImage(req: {
    prompt: string
    referenceImage?: { url: string, weight?: number }
    aspectRatio: '9:16' | '16:9' | '1:1'
    seed?: number
    style?: string
  }): Promise<{ url: string, hash: string, costUsd: number }>

  upscale(req: { url: string, factor: 2 | 4 }): Promise<{ url: string, costUsd: number }>
}
```

### Video Provider

```typescript
interface VideoProvider {
  id: string
  capabilities: {
    imageToVideo: boolean
    textToVideo: boolean
    firstLastFrame: boolean
    cameraMovementSpec: boolean
    maxDurationSec: number
  }

  generateVideo(req: {
    firstFrame: { url: string }
    lastFrame?: { url: string }
    prompt: string
    cameraMovement?: string
    durationSec: number
  }): Promise<{
    url: string
    hash: string
    durationMs: number
    costUsd: number
  }>
}
```

### Voice Provider

```typescript
interface VoiceProvider {
  id: string
  capabilities: {
    cloning: boolean
    multilingual: boolean
    emotionControl: boolean
  }

  synthesize(req: {
    voiceId: string
    text: string
    pitch?: number
    rate?: number
    emotion?: string
  }): Promise<{
    url: string
    durationMs: number
    costUsd: number
  }>

  listVoices(): Promise<Voice[]>
}
```

---

## Folder Layout

```
mastra/lib/providers/
├── index.ts                  # provider registry + selectProvider()
├── types.ts                  # interfaces above
├── llm/
│   ├── byteplus-ark.ts       # current primary
│   ├── anthropic.ts          # premium fallback
│   ├── ollama.ts             # local fallback
│   └── openai-compatible.ts  # generic adapter base
├── image/
│   ├── flux2.ts              # via Pixazo
│   ├── imagen4.ts            # via Pixazo
│   ├── gemini-nano-banana.ts # for grid prompting
│   └── magnific.ts           # skin enhance
├── video/
│   ├── kling3.ts             # via Pixazo
│   ├── seedance2.ts          # via BytePlus
│   └── pixverse.ts           # cheap fallback
└── voice/
    ├── elevenlabs.ts
    └── byteplus-voice.ts
```

---

## Provider Registry

```typescript
// mastra/lib/providers/index.ts
const providers = {
  llm: {
    'byteplus-ark': new BytePlusArkProvider(),
    'anthropic': new AnthropicProvider(),
    'ollama': new OllamaProvider(),
  },
  image: {
    'flux2': new Flux2Provider(),
    'imagen4': new Imagen4Provider(),
    'nano-banana': new NanoBananaProvider(),
  },
  video: {
    'kling3': new Kling3Provider(),
    'seedance2': new Seedance2Provider(),
    'pixverse': new PixverseProvider(),
  },
  voice: {
    'elevenlabs': new ElevenLabsProvider(),
    'byteplus-voice': new BytePlusVoiceProvider(),
  },
}

export function selectProvider<T extends keyof typeof providers>(
  domain: T,
  id?: string
): typeof providers[T][string] {
  const domainProviders = providers[domain]
  const selectedId = id ?? defaultProviderId(domain)
  const provider = domainProviders[selectedId]
  if (!provider) throw new Error(`Unknown ${domain} provider: ${selectedId}`)
  return provider
}

function defaultProviderId(domain: string): string {
  return process.env[`DEFAULT_${domain.toUpperCase()}_PROVIDER`] ?? FALLBACK_DEFAULTS[domain]
}
```

---

## Fallback Chain

When primary provider fails, transparent fallback to next.

```typescript
// mastra/lib/providers/with-fallback.ts
async function withFallback<T>(
  domain: 'llm' | 'image' | 'video' | 'voice',
  call: (provider: AnyProvider) => Promise<T>,
  chain: string[]  // ['byteplus-ark', 'anthropic', 'ollama']
): Promise<T> {
  let lastError: Error | undefined

  for (const providerId of chain) {
    try {
      const provider = selectProvider(domain, providerId)
      const result = await call(provider)

      // Track which provider actually served
      metrics.increment('provider.served', { domain, providerId })

      return result
    } catch (err) {
      lastError = err as Error
      metrics.increment('provider.failed', { domain, providerId, reason: err.message })

      // Don't fall back on user errors (4xx-equivalent)
      if (isUserError(err)) throw err

      // Continue to next provider
    }
  }

  throw new Error(`All ${domain} providers in chain failed. Last error: ${lastError?.message}`)
}

// Usage
const result = await withFallback('llm',
  (p) => p.generate({ model: 'seed-2-0-pro-260328', ... }),
  ['byteplus-ark', 'anthropic', 'ollama']
)
```

### Per-Stage Default Chains

```typescript
const DEFAULT_CHAINS = {
  // LLM by use case
  llm_scoring: ['byteplus-ark', 'anthropic'],          // need quality
  llm_generation: ['byteplus-ark', 'anthropic', 'ollama'],
  llm_fast: ['byteplus-ark', 'ollama'],                // cost matters

  // Image by use case
  image_hero: ['imagen4', 'flux2'],                    // canonical refs
  image_scene: ['flux2', 'imagen4'],                    // bulk
  image_grid: ['nano-banana'],                          // only one supports

  // Video by scene type
  video_drama: ['kling3', 'seedance2', 'pixverse'],
  video_action: ['seedance2', 'kling3', 'pixverse'],

  // Voice
  voice: ['elevenlabs', 'byteplus-voice'],
}
```

---

## Health Checks + Circuit Breaker

```typescript
// Skip provider in chain if recent failure rate > threshold
class CircuitBreaker {
  private failures = new Map<string, number[]>()  // providerId → recent failure timestamps

  shouldSkip(providerId: string): boolean {
    const recent = this.failures.get(providerId) ?? []
    const fiveMinAgo = Date.now() - 5 * 60 * 1000
    const recentFailures = recent.filter(t => t > fiveMinAgo)

    return recentFailures.length >= 5  // 5 failures in 5 min = open circuit
  }

  recordFailure(providerId: string) {
    const arr = this.failures.get(providerId) ?? []
    arr.push(Date.now())
    this.failures.set(providerId, arr.slice(-10))  // keep last 10
  }
}

// Cron: every 60s, hit healthCheck() on all providers, log latency
```

---

## Provider-Specific Quirks (Document As You Find)

| Provider | Quirk | Workaround |
|----------|-------|-----------|
| BytePlus Ark Seed 2 Pro | Returns `reasoning_content` always | SDK ignores; counts as billed tokens silently |
| BytePlus Ark | Region in hostname (`ark.ap-southeast.bytepluses.com`) | Hardcode in env, don't compose at runtime |
| Pixazo (Kling) | Async job model, must poll | Wrap in `awaitJob()` helper with backoff |
| ElevenLabs | 10k chars/month free tier | Track usage, hard cap at 9k |
| Magnific | Removes face details (war paint, blood) | Apply BEFORE FX, not after |
| Ollama | Slow on first request after idle | Pre-warm on worker boot |

---

## Migration Path (Current → Target)

### Current

```typescript
// mastra/lib/models.ts (today)
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'

const llm = createOpenAICompatible({
  baseURL: process.env.LLM_BASE_URL,
  apiKey: process.env.LLM_API_KEY,
})
export const generationModel = llm(process.env.LLM_GENERATION_MODEL)
```

### Target

```typescript
// mastra/lib/models.ts (after refactor)
import { selectProvider, withFallback } from './providers'

export async function generationModel(req: GenerateRequest) {
  return withFallback('llm', (p) => p.generate(req), DEFAULT_CHAINS.llm_generation)
}
```

### Migration Steps

1. Build provider interfaces (`types.ts`)
2. Wrap current OpenAI-compatible call as `byteplus-ark.ts` adapter
3. Build registry (`index.ts`)
4. Add `withFallback` wrapper
5. Switch agent imports one by one
6. Add circuit breaker
7. Add second provider per domain (e.g., Anthropic for LLM)

---

## Backlog

- [ ] Define `LLMProvider`, `ImageProvider`, `VideoProvider`, `VoiceProvider` interfaces
- [ ] Implement `byteplus-ark.ts` LLM adapter (current primary)
- [ ] Implement `anthropic.ts` LLM adapter (fallback)
- [ ] Implement `flux2.ts` + `kling3.ts` via Pixazo
- [ ] Implement `seedance2.ts` via BytePlus
- [ ] Build `withFallback` + `CircuitBreaker`
- [ ] Add `defaultChain` config in env
- [ ] Add provider health-check cron
- [ ] Add provider-quirks docs as discovered
- [ ] Migrate all agent imports to new provider layer
