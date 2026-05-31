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

// Check IMAGE_PROVIDER at call time — simple string match, no prefix sniffing.
// Set IMAGE_PROVIDER=cloudflare in model_configs or .env to switch providers.
// Default: byteplus. CF model selection done via CF_T2I_MODEL / CF_I2I_MODEL env vars.
function getProvider(): ImageProvider {
  const provider = (process.env.IMAGE_PROVIDER ?? "byteplus").trim().toLowerCase();
  if (provider === "cloudflare" || provider === "cf") return cloudflare;
  return byteplus;
}

/**
 * Route-aware image provider.
 * Routing controlled by IMAGE_PROVIDER env var (byteplus | cloudflare).
 * IMAGE_T2I_MODEL / IMAGE_I2I_MODEL control which BytePlus model to use.
 * CF_T2I_MODEL / CF_I2I_MODEL control which Cloudflare model to use.
 */
export const imageProviderRouter: ImageProvider = {
  generateImage(req: GenerateImageRequest): Promise<GenerateImageResult> {
    const provider = getProvider();
    console.log(`[imageRouter] IMAGE_PROVIDER=${process.env.IMAGE_PROVIDER ?? "byteplus"} → ${provider === cloudflare ? "cloudflare" : "byteplus"}`);
    return provider.generateImage(req);
  },
};
