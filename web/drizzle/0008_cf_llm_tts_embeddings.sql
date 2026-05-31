-- Cloudflare Workers AI — LLM, TTS, and embedding models
-- Adds catalog rows to ai_models and runtime config keys to model_configs.

-- ── ai_models: LLM ────────────────────────────────────────────────────────────
INSERT INTO ai_models (id, name, label, category, tag, provider, enabled)
VALUES
  (gen_random_uuid(), '@cf/meta/llama-4-scout-17b-16e-instruct',      'Llama 4 Scout 17B',   'llm',   'Pro',   'cloudflare', true),
  (gen_random_uuid(), '@cf/meta/llama-3.3-70b-instruct-fp8-fast',     'Llama 3.3 70B FP8',   'llm',   'Pro',   'cloudflare', true),
  (gen_random_uuid(), '@cf/meta/llama-3.1-8b-instruct',               'Llama 3.1 8B',        'llm',   'Fast',  'cloudflare', true),
  (gen_random_uuid(), '@cf/deepseek-ai/deepseek-r1-distill-qwen-32b', 'DeepSeek R1 32B',     'llm',   'Pro',   'cloudflare', true),
  (gen_random_uuid(), '@cf/qwen/qwen3-30b-a3b-fp8-fast',              'Qwen3 30B',           'llm',   'Fast',  'cloudflare', true)
ON CONFLICT (name) DO NOTHING;

-- ── ai_models: Embeddings ─────────────────────────────────────────────────────
INSERT INTO ai_models (id, name, label, category, tag, provider, enabled)
VALUES
  (gen_random_uuid(), '@cf/baai/bge-large-en-v1.5', 'BGE Large EN v1.5', 'llm', 'Embed', 'cloudflare', true),
  (gen_random_uuid(), '@cf/baai/bge-base-en-v1.5',  'BGE Base EN v1.5',  'llm', 'Embed', 'cloudflare', true),
  (gen_random_uuid(), '@cf/baai/bge-small-en-v1.5', 'BGE Small EN v1.5', 'llm', 'Embed', 'cloudflare', true)
ON CONFLICT (name) DO NOTHING;

-- ── ai_models: TTS ────────────────────────────────────────────────────────────
INSERT INTO ai_models (id, name, label, category, tag, provider, enabled)
VALUES
  (gen_random_uuid(), '@cf/openai/aura-2-en',    'Aura 2 English', 'audio', 'TTS', 'cloudflare', true),
  (gen_random_uuid(), '@cf/openai/aura-2-es',    'Aura 2 Spanish', 'audio', 'TTS', 'cloudflare', true),
  (gen_random_uuid(), '@cf/myshell-ai/melotts',  'MeloTTS',        'audio', 'TTS', 'cloudflare', true)
ON CONFLICT (name) DO NOTHING;

-- ── model_configs: LLM provider + CF model keys ───────────────────────────────
INSERT INTO model_configs (key, value, label, category, description, updated_at)
VALUES
  ('LLM_PROVIDER',            'byteplus',                                 'LLM Provider',        'llm',   'byteplus | cloudflare',                         NOW()),
  ('CF_LLM_GENERATION_MODEL', '@cf/meta/llama-4-scout-17b-16e-instruct',  'CF Generation Model', 'llm',   'CF Workers AI model for arc + dialogue writing', NOW()),
  ('CF_LLM_SCORING_MODEL',    '@cf/meta/llama-3.3-70b-instruct-fp8-fast', 'CF Scoring Model',    'llm',   'CF Workers AI model for critic scoring passes',   NOW()),
  ('CF_LLM_FAST_MODEL',       '@cf/meta/llama-3.1-8b-instruct',           'CF Fast Model',       'llm',   'CF Workers AI model for quick classification',    NOW())
ON CONFLICT (key) DO NOTHING;

-- ── model_configs: TTS provider + CF TTS key ─────────────────────────────────
INSERT INTO model_configs (key, value, label, category, description, updated_at)
VALUES
  ('TTS_PROVIDER', 'elevenlabs',           'TTS Provider', 'audio', 'elevenlabs | cloudflare',           NOW()),
  ('CF_TTS_MODEL', '@cf/openai/aura-2-en', 'CF TTS Model', 'audio', 'CF Workers AI voice synthesis model', NOW())
ON CONFLICT (key) DO NOTHING;

-- ── model_configs: CF Embedding key ──────────────────────────────────────────
INSERT INTO model_configs (key, value, label, category, description, updated_at)
VALUES
  ('CF_EMBEDDING_MODEL', '@cf/baai/bge-large-en-v1.5', 'CF Embedding Model', 'llm', 'Used for pgvector semantic memory (1024-dim)', NOW())
ON CONFLICT (key) DO NOTHING;
