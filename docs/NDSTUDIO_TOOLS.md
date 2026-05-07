# nd-studiopro.com — Available AI Tools

URL: https://nd-studiopro.com

---

## IMAGE Tools

| Tool | Model | Needs Image | Needs Ref | Notes |
|------|-------|:-----------:|:---------:|-------|
| Nano Banana Pro | Gemini 3 | ✓ | ✓ | 4K, complex compositions, follows long prompts |
| Nano Banana Pro Flash | Gemini 3.1 Flash | ✓ | ✓ | Faster variant |
| Imagen 4 Fast | Google Imagen 4 | — | — | Prompt only, studio quality, fast |
| Imagen 4 Ultra | Google Imagen 4 | — | — | Prompt only, highest photorealism |
| Gemini 2.5 Flash Image | Gemini 2.5 Flash | ✓ | ✓ | Up to 3 ref images, style transfer / editing |
| Flux 2 Pro | Flux 2 | ✓ | — | Image-to-Image + Prompt Upsampling |
| Flux 2 Turbo | Flux 2 | — | — | Speed-optimized |
| SeeDream 4.5 Edit | SeeDream 4.5 | ✓ | ✓ | High-fidelity, preserves subject details/style |
| Runway | Runway | — | — | Text-to-image |

---

## VIDEO Tools

| Tool | Model | Needs Image | Needs Ref | Notes |
|------|-------|:-----------:|:---------:|-------|
| Kling 2.6 Motion Control Std | Kling 2.6 | ✓ | ✓ | Transfer motion from video to image |
| Kling 2.6 Motion Control Pro | Kling 2.6 Pro | ✓ | ✓ | Higher quality, complex movements |
| Kling 3 Motion Control Std | Kling 3 | ✓ | ✓ | Better physics understanding |
| Kling 3 Motion Control Pro | Kling 3 Pro | ✓ | ✓ | Cinematic quality motion control |
| Kling 2.6 Pro I2V | Kling 2.6 Pro | ✓ | — | Image-to-Video, 16:9 or 9:16 |
| Kling 3 Standard | Kling 3 | ✓ | — | Text/image guided video |
| Kling 3 Pro | Kling 3 Pro | ✓ | — | High quality, longer duration |
| Kling 3 Omni Pro | Kling 3 Omni | ✓ | ✓ | Multi-modal, advanced |
| Pixverse V5 | Pixverse | ✓ | — | Nature scenes, particle effects |
| Seedance 1.5 Pro | Seedance | ✓ | — | Audio + camera control |
| Veo 3.1 Image to Video | Google Veo 3.1 | ✓ | — | 4K + Audio |
| Veo 3.1 Reference to Video | Google Veo 3.1 | ✓ | ✓ | 1-3 ref images, consistent characters |

---

## AUDIO Tools

| Tool | Model | Notes |
|------|-------|-------|
| Voice Over | ElevenLabs Turbo v2.5 | Multi-language, prompt only |
| Music Generation | — | AI music from text prompts |

---

## Recommended for SnapDrama Pipeline

| Stage | Tool | Reason |
|-------|------|--------|
| Scene images (per beat) | **Imagen 4 Ultra** | Prompt-only, photorealistic |
| Character-consistent images | **SeeDream 4.5 Edit** or **Gemini 2.5 Flash** | Ref image support |
| Image → Video (per episode) | **Kling 3 Pro** or **Veo 3.1 I2V** | High quality I2V |
| Voice over | **Voice Over** (ElevenLabs Turbo) | Replaces direct ElevenLabs API |
| BGM / soundtrack | **Music Generation** | Text-to-music |
