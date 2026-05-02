import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

const baseURL = `${process.env.OLLAMA_BASE_URL ?? "http://localhost:11434"}/v1`;

// Custom fetch with 15-min timeout — Ollama local inference can be slow
const fetchWithTimeout: typeof fetch = (url, options) => {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), 15 * 60 * 1000);
  const signal = options?.signal
    ? AbortSignal.any([options.signal as AbortSignal, controller.signal])
    : controller.signal;
  return fetch(url, { ...options, signal }).finally(() => clearTimeout(id));
};

const ollamaProvider = createOpenAICompatible({
  name: "ollama",
  baseURL,
  apiKey: "ollama",
  fetch: fetchWithTimeout,
});

// Pre-built model instances (AI SDK v5 compatible)
export const ollamaLlama32_3b  = ollamaProvider("llama3.2:3b");
export const ollamaGemma3_1b   = ollamaProvider("gemma3:1b");
export const ollamaQwen25_7b   = ollamaProvider("qwen2.5:7b");
// Optimized: repeat_penalty 1.15, num_ctx 2048, num_thread 12
export const ollamaQwen25Snap  = ollamaProvider("qwen2.5-snap");
