CREATE TABLE "model_configs" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL,
	"label" text NOT NULL,
	"category" text NOT NULL,
	"description" text,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
INSERT INTO "model_configs" ("key", "value", "label", "category", "description") VALUES
	('LLM_GENERATION_MODEL', 'seed-2-0-mini-260215', 'Generation Model', 'llm', 'Primary LLM for script & arc generation'),
	('LLM_SCORING_MODEL', 'seed-2-0-mini-260215', 'Scoring Model', 'llm', 'LLM used for critic scoring passes'),
	('LLM_FAST_MODEL', 'seed-2-0-mini-260215', 'Fast Model', 'llm', 'Lightweight LLM for quick classification tasks'),
	('IMAGE_T2I_MODEL', 'seedream-4-0-250828', 'Text-to-Image Model', 'image', 'Scene image generation from text prompt'),
	('IMAGE_I2I_MODEL', 'seededit-3-0-i2i-250628', 'Image-to-Image Model', 'image', 'Character ref editing via image-to-image'),
	('VIDEO_MODEL', 'seedance-1-5-pro-251215', 'Video Generation Model', 'video', 'Clip generation from scene image + prompt'),
	('AUDIO_VOICE_MODEL', 'eleven_multilingual_v2', 'Voice Synthesis Model', 'audio', 'ElevenLabs model for character TTS'),
	('CRITIC_ENABLED', 'false', 'Critic & Scoring', 'feature', 'Run holistic critique + retention scoring before media gen. Disable to skip LLM scoring stage.');
