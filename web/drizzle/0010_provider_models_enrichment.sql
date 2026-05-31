ALTER TABLE "provider_models"
  ADD COLUMN "domain"              text,
  ADD COLUMN "bp_status"           text,
  ADD COLUMN "task_types"          jsonb,
  ADD COLUMN "input_modalities"    jsonb,
  ADD COLUMN "output_modalities"   jsonb,
  ADD COLUMN "structured_outputs"  boolean,
  ADD COLUMN "function_calling"    boolean,
  ADD COLUMN "context_window"      integer;
