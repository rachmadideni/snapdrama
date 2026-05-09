/**
 * Image provider router — selects BytePlus or Cloudflare based on active model config.
 * The worker patches process.env at startup from model_configs DB table, so env vars
 * reflect the user's settings-page selection.
 */

import type { ImageProvider, GenerateImageRequest, GenerateImageResult } from "../types.js";
import { BytePlusImageProvider } from "./byteplus-image.js";
import { CloudflareImageProvider } from "./cloudflare-image.js";

const byteplus   = new BytePlusImageProvider();
const cloudflare = new CloudflareImageProvider();

function pickProvider(modelEnvKey: string): ImageProvider {
  const model = process.env[modelEnvKey] ?? "";
  return model.startsWith("@cf/") ? cloudflare : byteplus;
}

/**
 * Route-aware image provider. Reads IMAGE_T2I_MODEL / IMAGE_I2I_MODEL from env
 * (already patched by worker startup from DB) and dispatches to the right provider.
 */
export const imageProviderRouter: ImageProvider = {
  generateImage(req: GenerateImageRequest): Promise<GenerateImageResult> {
    const isI2I = !!(req.referenceImageUrl || req.referenceImageUrls?.length);
    const provider = pickProvider(isI2I ? "IMAGE_I2I_MODEL" : "IMAGE_T2I_MODEL");
    return provider.generateImage(req);
  },
};
