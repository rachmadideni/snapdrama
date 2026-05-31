import type { GenerateImageRequest, GenerateImageResult, ImageProvider } from "../types.js";

const BASE_URL = process.env.LLM_BASE_URL ?? "https://ark.ap-southeast.bytepluses.com/api/v3";
const API_KEY  = process.env.LLM_API_KEY  ?? "";

const MODEL_IDS = {
  "seedream-4-0":     process.env.IMAGE_T2I_MODEL ?? "seedream-4-0-250828",
  "seedream-4-5":     process.env.IMAGE_T2I_MODEL ?? "seedream-4-5-251128",
  "seededit-3-0-i2i": process.env.IMAGE_I2I_MODEL ?? "seededit-3-0-i2i-250628",
} as const;

const COST_PER_IMAGE = {
  "seedream-4-0":     0.030,
  "seedream-4-5":     0.030,
  "seededit-3-0-i2i": 0.020,
} as const;

interface ImageGenResponse {
  data: { url: string }[];
  error?: { message: string };
}

export class BytePlusImageProvider implements ImageProvider {
  async generateImage(req: GenerateImageRequest): Promise<GenerateImageResult> {
    const modelId = MODEL_IDS[req.model];
    if (modelId?.startsWith("@cf/")) {
      console.warn(`[BytePlus] model ID "${modelId}" looks like a Cloudflare model — set IMAGE_PROVIDER=cloudflare instead of putting CF IDs in IMAGE_T2I/I2I_MODEL`);
    }

    const defaultSize = req.model === "seededit-3-0-i2i"
      ? "adaptive"
      : "2K";  // both seedream-4-0 and seedream-4-5 support "2K"

    const body: Record<string, unknown> = {
      model: modelId,
      prompt: req.prompt,
      response_format: "url",
      size: req.size ?? defaultSize,
      watermark: false,
    };

    if (req.model === "seededit-3-0-i2i" || (req.model === "seedream-4-5" && (req.referenceImageUrls?.length || req.referenceImageUrl))) {
      // Build image array: prefer explicit referenceImageUrls, fallback single referenceImageUrl
      const refUrls = req.referenceImageUrls?.length
        ? req.referenceImageUrls
        : req.referenceImageUrl
          ? [req.referenceImageUrl]
          : null;
      if (!refUrls) throw new Error("seededit-3-0-i2i requires referenceImageUrl or referenceImageUrls");

      if (modelId.includes("seededit")) {
        // SeedEdit format: single string + guidance_scale
        body.image = refUrls[0];
        body.guidance_scale = req.guidanceScale ?? 5.5;
      } else {
        // Seedream I2I format: image array + sequential_image_generation
        body.image = refUrls;
        body.sequential_image_generation = "disabled";
      }
      if (req.seed != null) body.seed = req.seed;
    }

    const res = await fetch(`${BASE_URL}/images/generations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`BytePlus image gen failed ${res.status}: ${text}`);
    }

    const json: ImageGenResponse = await res.json();
    const url = json.data?.[0]?.url;
    if (!url) throw new Error(`BytePlus image gen: no url in response`);

    return { url, costUsd: COST_PER_IMAGE[req.model] };
  }
}

export const byteplusImageProvider = new BytePlusImageProvider();
