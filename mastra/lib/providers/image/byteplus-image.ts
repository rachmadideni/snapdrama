import type { GenerateImageRequest, GenerateImageResult, ImageProvider } from "../types.js";

const BASE_URL = process.env.LLM_BASE_URL ?? "https://ark.ap-southeast.bytepluses.com/api/v3";
const API_KEY  = process.env.LLM_API_KEY  ?? "";

const MODEL_IDS = {
  "seedream-4-0":     process.env.IMAGE_T2I_MODEL ?? "seedream-4-0-250828",
  "seededit-3-0-i2i": process.env.IMAGE_I2I_MODEL ?? "seededit-3-0-i2i-250628",
} as const;

const COST_PER_IMAGE = {
  "seedream-4-0":     0.030,
  "seededit-3-0-i2i": 0.020,
} as const;

interface ImageGenResponse {
  data: { url: string }[];
  error?: { message: string };
}

export class BytePlusImageProvider implements ImageProvider {
  async generateImage(req: GenerateImageRequest): Promise<GenerateImageResult> {
    const modelId = MODEL_IDS[req.model];

    const body: Record<string, unknown> = {
      model: modelId,
      prompt: req.prompt,
      response_format: "url",
      size: req.size ?? (req.model === "seededit-3-0-i2i" ? "adaptive" : "2K"),
      watermark: false,
    };

    if (req.model === "seededit-3-0-i2i") {
      if (!req.referenceImageUrl) throw new Error("seededit-3-0-i2i requires referenceImageUrl");
      body.image = req.referenceImageUrl;
      body.guidance_scale = req.guidanceScale ?? 5.5;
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
