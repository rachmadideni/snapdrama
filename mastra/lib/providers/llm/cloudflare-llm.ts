import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

const cfLlm = createOpenAICompatible({
  name: "cloudflare",
  baseURL: `https://api.cloudflare.com/client/v4/accounts/${process.env.CF_ACCOUNT_ID ?? ""}/ai/v1`,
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
