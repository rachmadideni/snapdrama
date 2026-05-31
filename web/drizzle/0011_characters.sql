CREATE TABLE "characters" (
  "id"               uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name"             text NOT NULL,
  "gender"           text,
  "age_range"        text,
  "archetype"        text,
  "description"      text,
  "appearance_prompt" text,
  "personality_tags" jsonb,
  "portrait_url"     text,
  "status"           text NOT NULL DEFAULT 'draft',
  "created_at"       timestamp NOT NULL DEFAULT now(),
  "updated_at"       timestamp NOT NULL DEFAULT now()
);

CREATE INDEX "idx_characters_status" ON "characters" ("status");
