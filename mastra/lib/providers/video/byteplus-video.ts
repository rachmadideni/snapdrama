import type { GenerateVideoRequest, GenerateVideoResult, VideoProvider } from "../types.js";

const BASE_URL = process.env.LLM_BASE_URL ?? "https://ark.ap-southeast.bytepluses.com/api/v3";
const API_KEY  = process.env.LLM_API_KEY  ?? "";

const MODEL_IDS = {
  "seedance-1-5-pro": process.env.VIDEO_MODEL ?? "seedance-1-5-pro-251215",
} as const;

// Estimated cost per K output tokens (without audio)
const COST_PER_K_TOKENS = 0.0012;

const POLL_INTERVAL_MS = 5_000;
const POLL_TIMEOUT_MS  = 5 * 60_000; // 5 min max wait

interface TaskCreateResponse {
  id: string;
  status: string;
  error?: { message: string };
}

interface TaskStatusResponse {
  id: string;
  status: "submitted" | "running" | "succeeded" | "failed" | "cancelled";
  output?: {
    url: string;
    usage?: { total_tokens: number };
  };
  error?: { message: string };
}

export class BytePlusVideoProvider implements VideoProvider {
  async generateVideo(req: GenerateVideoRequest): Promise<GenerateVideoResult> {
    const modelId = MODEL_IDS[req.model];
    const textContent = `${req.textPrompt} --duration ${req.durationSec} --camerafixed ${req.cameraFixed ?? false}`;

    const contentParts: unknown[] = [
      { type: "text", text: textContent },
    ];

    if (req.imageUrl) {
      contentParts.push({
        type: "image_url",
        image_url: { url: req.imageUrl },
      });
    }

    // Submit task
    const submitRes = await fetch(`${BASE_URL}/contents/generations/tasks`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({ model: modelId, content: contentParts }),
    });

    if (!submitRes.ok) {
      const text = await submitRes.text();
      throw new Error(`BytePlus video submit failed ${submitRes.status}: ${text}`);
    }

    const task: TaskCreateResponse = await submitRes.json();
    if (!task.id) throw new Error(`BytePlus video: no task id in response`);

    // Poll until done
    const deadline = Date.now() + POLL_TIMEOUT_MS;
    while (Date.now() < deadline) {
      await sleep(POLL_INTERVAL_MS);

      const pollRes = await fetch(`${BASE_URL}/contents/generations/tasks/${task.id}`, {
        headers: { Authorization: `Bearer ${API_KEY}` },
      });

      if (!pollRes.ok) continue;

      const status: TaskStatusResponse = await pollRes.json();

      if (status.status === "succeeded") {
        const url = status.output?.url;
        if (!url) throw new Error("BytePlus video: succeeded but no output url");

        const tokens = status.output?.usage?.total_tokens ?? 0;
        const costUsd = (tokens / 1000) * COST_PER_K_TOKENS;

        return {
          url,
          durationMs: req.durationSec * 1000,
          costUsd,
        };
      }

      if (status.status === "failed" || status.status === "cancelled") {
        throw new Error(`BytePlus video task ${status.status}: ${status.error?.message ?? "unknown"}`);
      }
    }

    throw new Error(`BytePlus video task ${task.id} timed out after ${POLL_TIMEOUT_MS / 1000}s`);
  }
}

export const byteplusVideoProvider = new BytePlusVideoProvider();

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
