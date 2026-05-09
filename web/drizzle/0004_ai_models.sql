CREATE TABLE "ai_models" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL UNIQUE,
	"label" text NOT NULL,
	"category" text NOT NULL,
	"tag" text,
	"provider" text,
	"enabled" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_ai_models_category" ON "ai_models" ("category");
--> statement-breakpoint
INSERT INTO "ai_models" ("name", "label", "category", "tag", "provider") VALUES
	-- LLM
	('seed-2-0-pro-260328',        'Seed-2.0 Pro',              'llm',   'Pro',   'byteplus-ark'),
	('seed-2-0-mini-260215',       'Seed-2.0 Mini',             'llm',   'Fast',  'byteplus-ark'),
	('seed-2-0-lite-260228',       'Seed-2.0 Lite',             'llm',   'Lite',  'byteplus-ark'),
	-- Image
	('seedream-4-0-250828',        'SeedDream 4.0',             'image', 'T2I',   'byteplus-ark'),
	('seededit-3-0-i2i-250628',    'SeedEdit 3.0 (i2i)',        'image', 'I2I',   'byteplus-ark'),
	-- Video
	('seedance-1-5-pro-251215',    'Seedance 1.5 Pro',          'video', 'Pro',   'byteplus-ark'),
	('seedance-1-0-lite-250415',   'Seedance 1.0 Lite',         'video', 'Lite',  'byteplus-ark'),
	-- Audio
	('eleven_multilingual_v2',     'ElevenLabs Multilingual v2','audio', 'ML',    'elevenlabs'),
	('eleven_turbo_v2_5',          'ElevenLabs Turbo v2.5',     'audio', 'Fast',  'elevenlabs'),
	('eleven_flash_v2_5',          'ElevenLabs Flash v2.5',     'audio', 'Lite',  'elevenlabs');
