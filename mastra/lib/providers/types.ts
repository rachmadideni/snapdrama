export interface GenerateTextRequest {
  model: string;
  messages: { role: "system" | "user" | "assistant"; content: string }[];
  temperature?: number;
  maxTokens?: number;
  schema?: Record<string, unknown>;
}

export interface GenerateTextResult {
  content: string;
  usage: { inputTokens: number; outputTokens: number; costUsd: number };
  finishReason: "stop" | "length" | "error";
}

export interface GenerateImageRequest {
  model: "seedream-4-0" | "seededit-3-0-i2i";
  prompt: string;
  referenceImageUrl?: string;   // single reference (SeedEdit i2i or legacy)
  referenceImageUrls?: string[]; // multi-image reference (Seedream i2i — array format)
  size?: "1K" | "2K" | "adaptive";
  seed?: number;
  guidanceScale?: number;       // SeedEdit only
}

export interface GenerateImageResult {
  url: string;
  costUsd: number;
}

export interface GenerateVideoRequest {
  model: "seedance-1-5-pro";
  textPrompt: string;
  imageUrl?: string; // first-frame anchor
  durationSec: number;
  cameraFixed?: boolean;
}

export interface GenerateVideoResult {
  url: string;
  durationMs: number;
  costUsd: number;
}

export interface ImageProvider {
  generateImage(req: GenerateImageRequest): Promise<GenerateImageResult>;
}

export interface VideoProvider {
  generateVideo(req: GenerateVideoRequest): Promise<GenerateVideoResult>;
}
