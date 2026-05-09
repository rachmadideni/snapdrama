-- Cloudflare Workers AI image models
INSERT INTO ai_models (id, name, label, category, tag, provider, enabled)
VALUES
  (gen_random_uuid(), '@cf/black-forest-labs/flux-1-schnell', 'Flux 1 Schnell',              'image', 'T2I',  'cloudflare', true),
  (gen_random_uuid(), '@cf/stabilityai/stable-diffusion-xl-base-1.0', 'Stable Diffusion XL', 'image', 'T2I',  'cloudflare', true),
  (gen_random_uuid(), '@cf/runwayml/stable-diffusion-v1-5-img2img',   'SD 1.5 img2img',      'image', 'I2I',  'cloudflare', true),
  (gen_random_uuid(), '@cf/lykon/dreamshaper-8-lcm',                  'DreamShaper 8 LCM',   'image', 'Fast', 'cloudflare', true)
ON CONFLICT (name) DO NOTHING;
