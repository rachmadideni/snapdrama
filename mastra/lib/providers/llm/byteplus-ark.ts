import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

const BASE_URL = process.env.LLM_BASE_URL ?? "https://ark.ap-southeast.bytepluses.com/api/v3";
const API_KEY  = process.env.LLM_API_KEY  ?? "";
const TIMEOUT  = parseInt(process.env.LLM_TIMEOUT_MS ?? "120000");

const fetchWithTimeout: typeof fetch = (url, options) => {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), TIMEOUT);
  const sig = options?.signal
    ? AbortSignal.any([options.signal as AbortSignal, ctrl.signal])
    : ctrl.signal;
  return fetch(url, { ...options, signal: sig }).finally(() => clearTimeout(id));
};

export const byteplusArk = createOpenAICompatible({
  name: process.env.LLM_PROVIDER_NAME ?? "byteplus-ark",
  baseURL: BASE_URL,
  apiKey: API_KEY,
  fetch: fetchWithTimeout,
});

export const scoringModel    = byteplusArk(process.env.LLM_SCORING_MODEL    ?? "seed-2-0-pro-260328");
export const generationModel = byteplusArk(process.env.LLM_GENERATION_MODEL ?? "seed-2-0-pro-260328");
export const fastModel       = byteplusArk(process.env.LLM_FAST_MODEL       ?? "seed-2-0-pro-260328");
export const defaultModel    = generationModel;
