-- IMAGE_PROVIDER config key — controls which image provider the worker uses.
-- Values: "byteplus" (default) | "cloudflare"
-- IMAGE_T2I_MODEL / IMAGE_I2I_MODEL remain for BytePlus model selection.
-- CF_T2I_MODEL / CF_I2I_MODEL control which Cloudflare model to use.
INSERT INTO model_configs (key, value, label, category, description, updated_at)
VALUES (
  'IMAGE_PROVIDER',
  'byteplus',
  'Image Provider',
  'image',
  'Image generation provider: byteplus or cloudflare',
  NOW()
)
ON CONFLICT (key) DO NOTHING;

-- Also add CF model config keys (separate from BytePlus model keys)
INSERT INTO model_configs (key, value, label, category, description, updated_at)
VALUES
  ('CF_T2I_MODEL', '@cf/black-forest-labs/flux-1-schnell', 'CF T2I Model', 'image', 'Cloudflare Workers AI text-to-image model', NOW()),
  ('CF_I2I_MODEL', '@cf/runwayml/stable-diffusion-v1-5-img2img', 'CF I2I Model', 'image', 'Cloudflare Workers AI image-to-image model', NOW())
ON CONFLICT (key) DO NOTHING;
