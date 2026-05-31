-- Create ai_providers table
CREATE TABLE "ai_providers" (
  "id"          uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug"        text NOT NULL UNIQUE,
  "name"        text NOT NULL,
  "base_url"    text NOT NULL,
  "api_key_env" text NOT NULL,
  "enabled"     boolean NOT NULL DEFAULT true
);

-- Seed known providers
INSERT INTO "ai_providers" ("slug", "name", "base_url", "api_key_env") VALUES
  ('byteplus-ark', 'BytePlus Ark',  'https://ark.ap-southeast.bytepluses.com/api/v3', 'LLM_API_KEY'),
  ('elevenlabs',   'ElevenLabs',    'https://api.elevenlabs.io',                       'ELEVENLABS_API_KEY'),
  ('cloudflare',   'Cloudflare AI', 'https://api.cloudflare.com/client/v4/accounts',   'CF_AI_TOKEN')
ON CONFLICT ("slug") DO NOTHING;

-- Create provider_models table (API-synced catalog, separate from ai_models)
CREATE TABLE "provider_models" (
  "id"          uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "provider_id" uuid NOT NULL REFERENCES "ai_providers"("id"),
  "name"        text NOT NULL UNIQUE,
  "label"       text NOT NULL,
  "category"    text NOT NULL,
  "tag"         text,
  "enabled"     boolean NOT NULL DEFAULT true
);

CREATE INDEX "idx_provider_models_category" ON "provider_models" ("category");
CREATE INDEX "idx_provider_models_provider" ON "provider_models" ("provider_id");
