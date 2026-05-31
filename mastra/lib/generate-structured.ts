import type { Agent } from "@mastra/core/agent";
import { z } from "zod";
import { jsonrepair } from "jsonrepair";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type GenerateOpts = Record<string, any>;

async function generateWithRetry(
  agent: Agent,
  prompt: string,
  opts?: GenerateOpts,
  maxRetries = 5,
) {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return await (agent.generate as any)(prompt, opts);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      const status = (err as { statusCode?: number })?.statusCode;

      // Extract wait time from "try again in Xs" messages
      const waitMatch = msg.match(/try again in ([\d.]+)s/i) ?? msg.match(/retry after ([\d.]+)/i);
      const waitSec = waitMatch ? Math.ceil(parseFloat(waitMatch[1])) + 1 : null;

      // Handle rate limits (429) and provider errors (503/502)
      const isRateLimit = status === 429 || msg.toLowerCase().includes("rate limit");
      const isProviderError = status === 503 || status === 502 || msg.includes("Provider returned error");

      if (isRateLimit || isProviderError) {
        const delay = waitSec ?? (isProviderError ? 5 : 15);
        console.warn(`[generateStructured] ${isRateLimit ? "Rate limit" : "Provider error"} — waiting ${delay}s (attempt ${attempt + 1}/${maxRetries})`);
        await sleep(delay * 1000);
        continue;
      }
      throw err;
    }
  }
  throw new Error("generateStructured: max retries exceeded");
}

/**
 * Provider-agnostic structured generation.
 * Asks agent to return JSON in text, then parses + validates with Zod.
 * Works with Groq, Gemini, Ollama, Anthropic — any model.
 * Uses jsonrepair to fix common LLM JSON issues (trailing commas, missing quotes, etc.)
 */
export async function generateStructured<T>(
  agent: Agent,
  prompt: string,
  schema: z.ZodType<T>,
  { maxTokens }: { maxTokens?: number } = {},
): Promise<T> {
  // Build field hint from Zod object shape
  const fieldHint = (() => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const def = (schema as any)._def;
      if (def?.typeName === "ZodObject") {
        const keys = Object.keys(def.shape());
        return `\nReturn a JSON object with exactly these top-level keys: ${keys.join(", ")}.`;
      }
      if (def?.typeName === "ZodArray") return "\nReturn a JSON array.";
    } catch { /* ignore */ }
    return "";
  })();

  const fullPrompt = `${prompt}

IMPORTANT: Respond with ONLY a valid JSON object or array. No markdown code blocks, no explanation, no preamble. Raw JSON only.${fieldHint}`;

  // Convert Zod → JSON Schema for Ollama structured output (enforces shape at decode time)
  // No response_format — local Ollama models loop when this is set.
  // JSON enforced via prompt instruction only.
  const opts: GenerateOpts = maxTokens ? { maxTokens } : {};

  if (process.env.DEBUG_PROMPTS === "true") {
    console.log(`\n${"=".repeat(60)}`);
    console.log(`[PROMPT ${new Date().toISOString()}]`);
    console.log(`[FIELD_HINT]${fieldHint || " (none)"}`);
    console.log(`[FULL_PROMPT]\n${fullPrompt}`);
    console.log("=".repeat(60));
  }

  const res = await generateWithRetry(agent, fullPrompt, opts);
  const raw = (res.text ?? "").trim();

  // Raw response logging disabled — set DEBUG_RESPONSES=true to re-enable
  if (process.env.DEBUG_RESPONSES === "true") {
    console.log(`[RESPONSE ${new Date().toISOString()}]\n${raw.slice(0, 400)}\n===`);
  }

  // Strip markdown code fences
  const stripped = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  // Extract first JSON block if model prefixed with text
  const extracted = (() => {
    const match = stripped.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
    return match ? match[1] : stripped;
  })();

  // Pre-clean before jsonrepair — fix common small-model JSON issues
  const preCleaned = extracted
    .replace(/,\s*([}\]])/g, "$1")           // trailing commas before } or ]
    .replace(/([}\]]),\s*([}\]])/g, "$1$2")  // double closing with comma between
    // Fix: "overall33" or `overall33` → "overall": 33  (LLM drops colon+space between key and value)
    .replace(/"?([a-zA-Z][a-zA-Z0-9_]*)(\d+)([,\s}\]])/g, (_m, k, v, tail) => `"${k}": ${v}${tail}`)
    // Fix: model closes outer object early then adds duplicate key
    // e.g. ..."}}, "beats":[  →  ..."},  (keep only one closing brace for beat obj)
    .replace(/\}\}\s*,\s*"beats"\s*:\s*\[/g, '}, "beats":[')
    .replace(/"characters"\s*:\s*"\[([^\]]*)\]"/g, (_match: string, inner: string) => {
      // "characters":"[\"A\",\"B\"]" → "characters":["A","B"]
      try { return `"characters":${inner.replace(/\\"/g, '"')}`; } catch { return _match; }
    });

  // Repair common LLM JSON issues then parse
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonrepair(preCleaned));
  } catch {
    // Truncation recovery: walk back from end, close open brackets, try jsonrepair
    let repaired = false;

    // Strategy 1: walk back char-by-char to last complete object/array boundary
    const closers = ["}]}", "}]", "}", "}}", "}]}", "]"];
    for (const closer of closers) {
      const idx = preCleaned.lastIndexOf(closer);
      if (idx > 0) {
        try {
          parsed = JSON.parse(jsonrepair(preCleaned.slice(0, idx + closer.length)));
          repaired = true;
          break;
        } catch { /* try next */ }
      }
    }

    // Strategy 2: count unclosed brackets and auto-close them
    if (!repaired) {
      try {
        let s = preCleaned;
        // Remove trailing incomplete string (e.g. "line": "Band ini...)
        s = s.replace(/"[^"]*$/, "");
        // Count open/close brackets
        let opens = 0; let openArr = 0;
        for (const ch of s) {
          if (ch === "{") opens++;
          else if (ch === "}") opens--;
          else if (ch === "[") openArr++;
          else if (ch === "]") openArr--;
        }
        // Strip trailing comma/colon fragments
        s = s.replace(/[,:{[]+\s*$/, "");
        // Close open arrays then objects
        s += "]".repeat(Math.max(0, openArr)) + "}".repeat(Math.max(0, opens));
        parsed = JSON.parse(jsonrepair(s));
        repaired = true;
      } catch { /* fall through */ }
    }

    if (!repaired) {
      throw new Error(
        `generateStructured: could not parse LLM output as JSON.\nRaw (first 300): ${raw.slice(0, 300)}`,
      );
    }
  }

  // Try direct parse first
  const direct = schema.safeParse(parsed);
  if (direct.success) return direct.data;

  // If model wrapped response in object (e.g. { "arc": {...} }), try each top-level value
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    for (const val of Object.values(parsed as Record<string, unknown>)) {
      const attempt = schema.safeParse(val);
      if (attempt.success) return attempt.data;
    }
  }

  // If model returned array but schema expects object, try first element
  if (Array.isArray(parsed) && parsed.length > 0) {
    const attempt = schema.safeParse(parsed[0]);
    if (attempt.success) return attempt.data;
  }

  // If schema expects array but model returned object, try wrapping
  if (!Array.isArray(parsed) && parsed && typeof parsed === "object") {
    const attempt = schema.safeParse([parsed]);
    if (attempt.success) return attempt.data;
  }

  // Log and throw a NON-RETRYABLE error to prevent Mastra pRetry from calling LLM again.
  // Zod validation failures are schema mismatches — retrying won't fix them.
  console.error("[generateStructured] Zod validation failed. Parsed value:", JSON.stringify(parsed, null, 2).slice(0, 500));

  const zodResult = schema.safeParse(parsed);
  if (!zodResult.success) {
    // Throw non-retryable error (no isRetryable flag)
    const err = new Error(`Schema validation failed: ${JSON.stringify(zodResult.error.issues.slice(0, 3))}`);
    (err as { isRetryable?: boolean }).isRetryable = false;
    throw err;
  }
  return zodResult.data;
}
