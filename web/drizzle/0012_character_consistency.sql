ALTER TABLE "characters"
  -- Identity
  ADD COLUMN "ethnicity"          text,
  ADD COLUMN "character_trope"    text,
  ADD COLUMN "emotional_type"     text,
  ADD COLUMN "social_class"       text,
  -- Visual Anchor
  ADD COLUMN "reference_image_url"  text,
  ADD COLUMN "reference_image_hash" text,
  ADD COLUMN "face_description"   text,
  ADD COLUMN "hair_description"   text,
  ADD COLUMN "signature_outfit"   text,
  ADD COLUMN "color_palette"      text,
  -- Expression Signature
  ADD COLUMN "default_expression" text,
  ADD COLUMN "signature_emotion"  text,
  ADD COLUMN "shot_style"         text,
  -- Behavioral Signature
  ADD COLUMN "recurring_gesture"  text,
  ADD COLUMN "speech_pattern"     text,
  -- Narrative Anchor
  ADD COLUMN "core_wound"         text,
  ADD COLUMN "signature_conflict" text;
