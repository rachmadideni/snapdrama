CREATE TABLE "character_ref_packs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"character_id" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"portrait_url" text,
	"portrait_hash" text,
	"reference_grid_url" text,
	"reference_grid_hash" text,
	"appearance_prompt" text DEFAULT '' NOT NULL,
	"voice_profile" jsonb,
	"personality_tags" jsonb,
	"approved" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"episode_num" integer NOT NULL,
	"clip_index" integer NOT NULL,
	"beat_label" text,
	"start_sec" numeric NOT NULL,
	"end_sec" numeric NOT NULL,
	"duration_sec" numeric NOT NULL,
	"shot_type" text,
	"camera_movement" text,
	"transition_type" text,
	"costume_lock" text,
	"scene_prompt" text,
	"action_score" numeric,
	"image_url" text,
	"image_hash" text,
	"video_url" text,
	"video_hash" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cost_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid,
	"job_id" text,
	"stage" text NOT NULL,
	"operation" text NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"cost_usd" numeric(10, 6) NOT NULL,
	"input_tokens" integer,
	"output_tokens" integer,
	"duration_ms" integer,
	"cache_hit" boolean DEFAULT false NOT NULL,
	"idempotency_key" text,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "cost_events_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "location_ref_packs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"location_id" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"reference_url" text,
	"reference_hash" text,
	"appearance_prompt" text DEFAULT '' NOT NULL,
	"lighting_profile" text,
	"color_grade" text,
	"context_images" jsonb,
	"approved" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"job_id" text,
	"brief" jsonb NOT NULL,
	"prompts" jsonb,
	"arc" jsonb,
	"character_sheets" jsonb,
	"beat_sheets" jsonb,
	"voice_profiles" jsonb,
	"scripts" jsonb,
	"image_assets" jsonb,
	"character_refs" jsonb,
	"video_assets" jsonb,
	"audio_assets" jsonb
);
--> statement-breakpoint
ALTER TABLE "character_ref_packs" ADD CONSTRAINT "character_ref_packs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clips" ADD CONSTRAINT "clips_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cost_events" ADD CONSTRAINT "cost_events_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location_ref_packs" ADD CONSTRAINT "location_ref_packs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_char_ref_project" ON "character_ref_packs" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "idx_clips_project_ep" ON "clips" USING btree ("project_id","episode_num");--> statement-breakpoint
CREATE INDEX "idx_cost_project" ON "cost_events" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "idx_cost_stage" ON "cost_events" USING btree ("stage");--> statement-breakpoint
CREATE INDEX "idx_cost_created" ON "cost_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_loc_ref_project" ON "location_ref_packs" USING btree ("project_id");