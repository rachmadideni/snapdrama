import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

const baseURL = process.env.LLM_BASE_URL ?? "http://localhost:11434/v1";
const apiKey = process.env.LLM_API_KEY ?? "local";
const providerName = process.env.LLM_PROVIDER_NAME ?? "local";
const timeoutMs = parseInt(process.env.LLM_TIMEOUT_MS ?? "900000");

// Configurable timeout — local inference can be slow
const fetchWithTimeout: typeof fetch = (url, options) => {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  const signal = options?.signal
    ? AbortSignal.any([options.signal as AbortSignal, controller.signal])
    : controller.signal;
  return fetch(url, { ...options, signal }).finally(() => clearTimeout(id));
};

const llmProvider = createOpenAICompatible({
  name: providerName,
  baseURL,
  apiKey,
  fetch: fetchWithTimeout,
});

const defaultModelId = process.env.LLM_DEFAULT_MODEL ?? "qwen2.5-snap";

// Role-based model exports — configure via env for per-role routing
// scoringModel: critics, quality scorers (needs strict, high accuracy)
// generationModel: creative writing, arc/dialogue generation
// fastModel: cheap/fast tasks — beat planning, subtitles, manifests
export const scoringModel    = llmProvider(process.env.LLM_SCORING_MODEL    ?? defaultModelId);
export const generationModel = llmProvider(process.env.LLM_GENERATION_MODEL ?? defaultModelId);
export const fastModel       = llmProvider(process.env.LLM_FAST_MODEL       ?? defaultModelId);
export const defaultModel    = generationModel;
