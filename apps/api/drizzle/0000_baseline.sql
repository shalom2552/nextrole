CREATE TABLE "application_stage_history" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"application_id" uuid NOT NULL,
	"stage_id" uuid NOT NULL,
	"entered_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "applications" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone,
	"custom" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"organization_id" uuid NOT NULL,
	"role_id" uuid,
	"stage_id" uuid NOT NULL,
	"follow_up_at" timestamp with time zone,
	"follow_up_timed" boolean,
	"follow_up_note" text,
	"notes" jsonb,
	"notes_text" text,
	CONSTRAINT "applications_follow_up_date" CHECK (CASE WHEN "applications"."follow_up_at" IS NULL THEN "applications"."follow_up_timed" IS NULL AND "applications"."follow_up_note" IS NULL ELSE "applications"."follow_up_timed" IS NOT NULL END)
);
--> statement-breakpoint
CREATE TABLE "blocks" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone,
	"custom" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"name" text NOT NULL,
	"start_at" timestamp with time zone,
	"start_timed" boolean,
	"start_repeat" text,
	"start_days" smallint[] DEFAULT '{}' NOT NULL,
	"start_anchor" smallint,
	"start_until" date,
	"start_every" smallint,
	"end" timestamp with time zone NOT NULL,
	"color_id" uuid,
	"notes" jsonb,
	"notes_text" text,
	"remind" double precision,
	"series_id" uuid,
	"series_day" date,
	"skipped" boolean DEFAULT false NOT NULL,
	"routine" boolean DEFAULT false NOT NULL,
	"notes_cleared" boolean DEFAULT false NOT NULL,
	CONSTRAINT "blocks_start_date" CHECK (CASE WHEN "blocks"."start_at" IS NULL THEN "blocks"."start_timed" IS NULL AND "blocks"."start_repeat" IS NULL AND "blocks"."start_anchor" IS NULL AND cardinality("blocks"."start_days") = 0 ELSE "blocks"."start_timed" IS NOT NULL AND "blocks"."start_repeat" IS NOT NULL END),
	CONSTRAINT "blocks_start_repeat_known" CHECK ("blocks"."start_repeat" IN ('never', 'daily', 'weekly', 'monthly')),
	CONSTRAINT "blocks_start_days_known" CHECK ("blocks"."start_days" <@ '{0,1,2,3,4,5,6}'::smallint[] AND ("blocks"."start_repeat" = 'weekly' OR cardinality("blocks"."start_days") = 0)),
	CONSTRAINT "blocks_start_anchor_known" CHECK ("blocks"."start_anchor" IS NULL OR ("blocks"."start_repeat" = 'monthly' AND "blocks"."start_anchor" BETWEEN 1 AND 31)),
	CONSTRAINT "blocks_start_until_known" CHECK ("blocks"."start_until" IS NULL OR ("blocks"."start_repeat" IS NOT NULL AND "blocks"."start_repeat" <> 'never')),
	CONSTRAINT "blocks_start_every_known" CHECK ("blocks"."start_every" IS NULL OR ("blocks"."start_at" IS NOT NULL AND "blocks"."start_every" BETWEEN 1 AND 99))
);
--> statement-breakpoint
CREATE TABLE "change_rows" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "change_rows_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"change_id" uuid NOT NULL,
	"table_name" text NOT NULL,
	"row_id" uuid NOT NULL,
	"before" jsonb,
	"after" jsonb
);
--> statement-breakpoint
CREATE TABLE "changes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"label" text NOT NULL,
	"undone_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "contact_application_links" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"contact_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"role_id" uuid
);
--> statement-breakpoint
CREATE TABLE "contact_kinds" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"color_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contact_organization_links" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"contact_id" uuid NOT NULL,
	"organization_id" uuid NOT NULL,
	"role_id" uuid
);
--> statement-breakpoint
CREATE TABLE "contacts" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone,
	"custom" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"name" text NOT NULL,
	"kind_id" uuid,
	"email" text,
	"phone" text,
	"follow_up_at" timestamp with time zone,
	"follow_up_timed" boolean,
	"follow_up_note" text,
	"notes" jsonb,
	"notes_text" text,
	CONSTRAINT "contacts_follow_up_date" CHECK (CASE WHEN "contacts"."follow_up_at" IS NULL THEN "contacts"."follow_up_timed" IS NULL AND "contacts"."follow_up_note" IS NULL ELSE "contacts"."follow_up_timed" IS NOT NULL END)
);
--> statement-breakpoint
CREATE TABLE "custom_field_definitions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"entity_type" text NOT NULL,
	"label" text NOT NULL,
	"position" integer NOT NULL,
	"show_in_table" boolean DEFAULT false NOT NULL,
	"show_on_cards" boolean DEFAULT false NOT NULL,
	"show_on_calendar" boolean DEFAULT false NOT NULL,
	"kind" text NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"user_list_id" uuid,
	CONSTRAINT "custom_field_definitions_entity_type_known" CHECK ("custom_field_definitions"."entity_type" IN ('organizations', 'contacts', 'applications', 'interactions', 'notes', 'blocks', 'tasks')),
	CONSTRAINT "custom_field_definitions_kind_known" CHECK ("custom_field_definitions"."kind" IN ('text', 'longText', 'number', 'date', 'checkbox', 'url', 'email', 'phone', 'list', 'relation', 'salary'))
);
--> statement-breakpoint
CREATE TABLE "dashboard" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"layout" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "external_calendar_events" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"calendar_id" uuid NOT NULL,
	"uid" text NOT NULL,
	"title" text NOT NULL,
	"start_at" timestamp with time zone NOT NULL,
	"end_at" timestamp with time zone NOT NULL,
	"all_day" boolean DEFAULT false NOT NULL,
	"location" text,
	"description" text,
	"url" text
);
--> statement-breakpoint
CREATE TABLE "external_calendars" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"url" text NOT NULL,
	"source" text NOT NULL,
	"host" text NOT NULL,
	"etag" text,
	"last_modified" text,
	"last_fetched_at" timestamp with time zone,
	"last_synced_at" timestamp with time zone,
	"last_error" text
);
--> statement-breakpoint
CREATE TABLE "goal_ticks" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"goal_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "goals" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"number" integer NOT NULL,
	"on" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hiring_roles" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"color_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "installed_starter_fields" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"entity_type" text NOT NULL,
	"key" text NOT NULL,
	CONSTRAINT "installed_starter_fields_entity_type_known" CHECK ("installed_starter_fields"."entity_type" IN ('organizations', 'contacts', 'applications', 'interactions', 'notes', 'blocks', 'tasks'))
);
--> statement-breakpoint
CREATE TABLE "interactions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone,
	"custom" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"kind" text NOT NULL,
	"direction" text NOT NULL,
	"medium_id" uuid,
	"notes" jsonb,
	"notes_text" text,
	CONSTRAINT "interactions_kind_known" CHECK ("interactions"."kind" IN ('message', 'call', 'meeting')),
	CONSTRAINT "interactions_direction_known" CHECK ("interactions"."direction" IN ('outgoing', 'incoming'))
);
--> statement-breakpoint
CREATE TABLE "interactions_applications_links" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"record_id" uuid NOT NULL,
	"target_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "interactions_contacts_links" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"record_id" uuid NOT NULL,
	"target_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "interactions_organizations_links" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"record_id" uuid NOT NULL,
	"target_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "locations" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"color_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mediums" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"color_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mentions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"from_type" text NOT NULL,
	"from_id" uuid NOT NULL,
	"to_type" text NOT NULL,
	"to_id" uuid NOT NULL,
	CONSTRAINT "mentions_from_type_known" CHECK ("mentions"."from_type" IN ('organizations', 'contacts', 'applications', 'interactions', 'notes', 'blocks', 'tasks')),
	CONSTRAINT "mentions_to_type_known" CHECK ("mentions"."to_type" IN ('organizations', 'contacts', 'applications', 'interactions', 'notes', 'blocks', 'tasks'))
);
--> statement-breakpoint
CREATE TABLE "notes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone,
	"custom" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"title" text NOT NULL,
	"body" jsonb,
	"body_text" text,
	"reminder_at" timestamp with time zone,
	"reminder_timed" boolean,
	"reminder_repeat" text,
	"reminder_days" smallint[] DEFAULT '{}' NOT NULL,
	"reminder_anchor" smallint,
	"reminder_until" date,
	"reminder_every" smallint,
	"state" text NOT NULL,
	"pinned" boolean DEFAULT false NOT NULL,
	"color_id" uuid,
	CONSTRAINT "notes_reminder_date" CHECK (CASE WHEN "notes"."reminder_at" IS NULL THEN "notes"."reminder_timed" IS NULL AND "notes"."reminder_repeat" IS NULL AND "notes"."reminder_anchor" IS NULL AND cardinality("notes"."reminder_days") = 0 ELSE "notes"."reminder_timed" IS NOT NULL AND "notes"."reminder_repeat" IS NOT NULL END),
	CONSTRAINT "notes_reminder_repeat_known" CHECK ("notes"."reminder_repeat" IN ('never', 'daily', 'weekly', 'monthly')),
	CONSTRAINT "notes_reminder_days_known" CHECK ("notes"."reminder_days" <@ '{0,1,2,3,4,5,6}'::smallint[] AND ("notes"."reminder_repeat" = 'weekly' OR cardinality("notes"."reminder_days") = 0)),
	CONSTRAINT "notes_reminder_anchor_known" CHECK ("notes"."reminder_anchor" IS NULL OR ("notes"."reminder_repeat" = 'monthly' AND "notes"."reminder_anchor" BETWEEN 1 AND 31)),
	CONSTRAINT "notes_reminder_until_known" CHECK ("notes"."reminder_until" IS NULL OR ("notes"."reminder_repeat" IS NOT NULL AND "notes"."reminder_repeat" <> 'never')),
	CONSTRAINT "notes_reminder_every_known" CHECK ("notes"."reminder_every" IS NULL OR ("notes"."reminder_at" IS NOT NULL AND "notes"."reminder_every" BETWEEN 1 AND 99)),
	CONSTRAINT "notes_state_known" CHECK ("notes"."state" IN ('open', 'done'))
);
--> statement-breakpoint
CREATE TABLE "notification_states" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"key" text NOT NULL,
	"kind" text NOT NULL,
	"cause" text NOT NULL,
	"read_at" timestamp with time zone,
	"dismissed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "organization_kinds" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"color_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone,
	"custom" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"name" text NOT NULL,
	"kind_id" uuid,
	"location_id" uuid,
	"notes" jsonb,
	"notes_text" text
);
--> statement-breakpoint
CREATE TABLE "palette" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"hex" text NOT NULL,
	CONSTRAINT "palette_hex" CHECK ("palette"."hex" ~ '^#[0-9a-f]{6}$')
);
--> statement-breakpoint
CREATE TABLE "profile" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"full_name" text,
	"headline" text,
	"location_id" uuid,
	"email" text,
	"phone" text,
	"pitch" text,
	"linkedin" text,
	"github" text,
	"website" text,
	"salary_minimum" double precision,
	"salary_target" double precision,
	"notice_period" text,
	"available_from" date,
	"work_authorization" text,
	"currency" text,
	CONSTRAINT "profile_currency_code" CHECK ("profile"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE TABLE "profile_target_locations_links" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"record_id" uuid NOT NULL,
	"option_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "profile_target_roles_links" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"record_id" uuid NOT NULL,
	"option_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "push_config" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"public_key" text NOT NULL,
	"private_key" text NOT NULL,
	"subject" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "push_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"subscription_id" uuid NOT NULL,
	"key" text NOT NULL,
	"cause" text NOT NULL,
	"delivered_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"time_zone" text NOT NULL,
	"failures" integer DEFAULT 0 NOT NULL,
	"last_failed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "record_links" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"holder_type" text NOT NULL,
	"holder_id" uuid NOT NULL,
	"field" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" uuid NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "record_links_holder_type_known" CHECK ("record_links"."holder_type" IN ('blocks', 'tasks')),
	CONSTRAINT "record_links_target_type_known" CHECK ("record_links"."target_type" IN ('organizations', 'contacts', 'applications', 'notes', 'tasks'))
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"color_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "saved_views" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"entity_type" text NOT NULL,
	"key" text,
	"name" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"state" jsonb NOT NULL,
	CONSTRAINT "saved_views_entity_type_known" CHECK ("saved_views"."entity_type" IN ('organizations', 'contacts', 'applications', 'interactions', 'notes', 'blocks', 'tasks'))
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"theme" text DEFAULT 'system' NOT NULL,
	"accent_color" text DEFAULT 'white' NOT NULL,
	"reduce_motion" text DEFAULT 'system' NOT NULL,
	"stage_grace_minutes" integer DEFAULT 5 NOT NULL,
	"quiet_days" integer DEFAULT 7 NOT NULL,
	"organization_kinds_color" boolean DEFAULT false NOT NULL,
	"contact_kinds_color" boolean DEFAULT false NOT NULL,
	"locations_color" boolean DEFAULT false NOT NULL,
	"roles_color" boolean DEFAULT false NOT NULL,
	"hiring_roles_color" boolean DEFAULT false NOT NULL,
	"mediums_color" boolean DEFAULT false NOT NULL,
	"notify_digest" boolean DEFAULT true NOT NULL,
	"notify_follow_up_due" boolean DEFAULT true NOT NULL,
	"notify_reminder_due" boolean DEFAULT true NOT NULL,
	"notify_quiet" boolean DEFAULT true NOT NULL,
	"notify_planned" boolean DEFAULT true NOT NULL,
	"notify_block_start" boolean DEFAULT true NOT NULL,
	"digest_time" text DEFAULT '08:30' NOT NULL,
	"digest_days" smallint[] DEFAULT '{0,1,2,3,4,5,6}' NOT NULL,
	"reminder_lead" integer DEFAULT 60 NOT NULL,
	"calendar_view" text DEFAULT 'week' NOT NULL,
	"week_start" text DEFAULT 'monday' NOT NULL,
	"calendar_from" text DEFAULT '08:00' NOT NULL,
	"calendar_to" text DEFAULT '22:00' NOT NULL,
	"calendar_snap" text DEFAULT '15' NOT NULL,
	"applied_goal_on" boolean DEFAULT true NOT NULL,
	"applied_goal" integer DEFAULT 10 NOT NULL,
	"messages_sent_goal_on" boolean DEFAULT true NOT NULL,
	"messages_sent_goal" integer DEFAULT 20 NOT NULL,
	"tasks_done_goal_on" boolean DEFAULT true NOT NULL,
	"tasks_done_goal" integer DEFAULT 10 NOT NULL,
	"calls_held_goal_on" boolean DEFAULT false NOT NULL,
	"calls_held_goal" integer DEFAULT 3 NOT NULL,
	"people_added_goal_on" boolean DEFAULT false NOT NULL,
	"people_added_goal" integer DEFAULT 5 NOT NULL,
	"organizations_added_goal_on" boolean DEFAULT false NOT NULL,
	"organizations_added_goal" integer DEFAULT 5 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stages" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"category" text DEFAULT 'active' NOT NULL,
	"color_id" uuid NOT NULL,
	CONSTRAINT "stages_category_known" CHECK ("stages"."category" IN ('open', 'active', 'won', 'lost'))
);
--> statement-breakpoint
CREATE TABLE "task_ticks" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"task_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone,
	"custom" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"title" text NOT NULL,
	"day_at" timestamp with time zone,
	"day_timed" boolean,
	"day_repeat" text,
	"day_days" smallint[] DEFAULT '{}' NOT NULL,
	"day_anchor" smallint,
	"day_until" date,
	"day_every" smallint,
	"state" text NOT NULL,
	"notes" jsonb,
	"notes_text" text,
	CONSTRAINT "tasks_day_date" CHECK (CASE WHEN "tasks"."day_at" IS NULL THEN "tasks"."day_timed" IS NULL AND "tasks"."day_repeat" IS NULL AND "tasks"."day_anchor" IS NULL AND cardinality("tasks"."day_days") = 0 ELSE "tasks"."day_timed" IS NOT NULL AND "tasks"."day_repeat" IS NOT NULL END),
	CONSTRAINT "tasks_day_repeat_known" CHECK ("tasks"."day_repeat" IN ('never', 'daily', 'weekly', 'monthly')),
	CONSTRAINT "tasks_day_days_known" CHECK ("tasks"."day_days" <@ '{0,1,2,3,4,5,6}'::smallint[] AND ("tasks"."day_repeat" = 'weekly' OR cardinality("tasks"."day_days") = 0)),
	CONSTRAINT "tasks_day_anchor_known" CHECK ("tasks"."day_anchor" IS NULL OR ("tasks"."day_repeat" = 'monthly' AND "tasks"."day_anchor" BETWEEN 1 AND 31)),
	CONSTRAINT "tasks_day_until_known" CHECK ("tasks"."day_until" IS NULL OR ("tasks"."day_repeat" IS NOT NULL AND "tasks"."day_repeat" <> 'never')),
	CONSTRAINT "tasks_day_every_known" CHECK ("tasks"."day_every" IS NULL OR ("tasks"."day_at" IS NOT NULL AND "tasks"."day_every" BETWEEN 1 AND 99)),
	CONSTRAINT "tasks_state_known" CHECK ("tasks"."state" IN ('open', 'done'))
);
--> statement-breakpoint
CREATE TABLE "user_list_options" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"list_id" uuid NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"color_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_lists" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"title" text NOT NULL,
	"colored" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "application_stage_history" ADD CONSTRAINT "application_stage_history_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_stage_history" ADD CONSTRAINT "application_stage_history_stage_id_stages_id_fk" FOREIGN KEY ("stage_id") REFERENCES "public"."stages"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_stage_id_stages_id_fk" FOREIGN KEY ("stage_id") REFERENCES "public"."stages"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_color_id_palette_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."palette"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blocks" ADD CONSTRAINT "blocks_series_id_blocks_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."blocks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "change_rows" ADD CONSTRAINT "change_rows_change_id_changes_id_fk" FOREIGN KEY ("change_id") REFERENCES "public"."changes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_application_links" ADD CONSTRAINT "contact_application_links_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_application_links" ADD CONSTRAINT "contact_application_links_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_application_links" ADD CONSTRAINT "contact_application_links_role_id_hiring_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."hiring_roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_kinds" ADD CONSTRAINT "contact_kinds_color_id_palette_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."palette"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_organization_links" ADD CONSTRAINT "contact_organization_links_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_organization_links" ADD CONSTRAINT "contact_organization_links_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_organization_links" ADD CONSTRAINT "contact_organization_links_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_kind_id_contact_kinds_id_fk" FOREIGN KEY ("kind_id") REFERENCES "public"."contact_kinds"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "custom_field_definitions" ADD CONSTRAINT "custom_field_definitions_user_list_id_user_lists_id_fk" FOREIGN KEY ("user_list_id") REFERENCES "public"."user_lists"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "external_calendar_events" ADD CONSTRAINT "external_calendar_events_calendar_id_external_calendars_id_fk" FOREIGN KEY ("calendar_id") REFERENCES "public"."external_calendars"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_ticks" ADD CONSTRAINT "goal_ticks_goal_id_goals_id_fk" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_roles" ADD CONSTRAINT "hiring_roles_color_id_palette_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."palette"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interactions" ADD CONSTRAINT "interactions_medium_id_mediums_id_fk" FOREIGN KEY ("medium_id") REFERENCES "public"."mediums"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interactions_applications_links" ADD CONSTRAINT "interactions_applications_links_record_id_interactions_id_fk" FOREIGN KEY ("record_id") REFERENCES "public"."interactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interactions_applications_links" ADD CONSTRAINT "interactions_applications_links_target_id_applications_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interactions_contacts_links" ADD CONSTRAINT "interactions_contacts_links_record_id_interactions_id_fk" FOREIGN KEY ("record_id") REFERENCES "public"."interactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interactions_contacts_links" ADD CONSTRAINT "interactions_contacts_links_target_id_contacts_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."contacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interactions_organizations_links" ADD CONSTRAINT "interactions_organizations_links_record_id_interactions_id_fk" FOREIGN KEY ("record_id") REFERENCES "public"."interactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "interactions_organizations_links" ADD CONSTRAINT "interactions_organizations_links_target_id_organizations_id_fk" FOREIGN KEY ("target_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "locations" ADD CONSTRAINT "locations_color_id_palette_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."palette"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mediums" ADD CONSTRAINT "mediums_color_id_palette_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."palette"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_color_id_palette_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."palette"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_kinds" ADD CONSTRAINT "organization_kinds_color_id_palette_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."palette"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_kind_id_organization_kinds_id_fk" FOREIGN KEY ("kind_id") REFERENCES "public"."organization_kinds"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile" ADD CONSTRAINT "profile_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_target_locations_links" ADD CONSTRAINT "profile_target_locations_links_record_id_profile_id_fk" FOREIGN KEY ("record_id") REFERENCES "public"."profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_target_locations_links" ADD CONSTRAINT "profile_target_locations_links_option_id_locations_id_fk" FOREIGN KEY ("option_id") REFERENCES "public"."locations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_target_roles_links" ADD CONSTRAINT "profile_target_roles_links_record_id_profile_id_fk" FOREIGN KEY ("record_id") REFERENCES "public"."profile"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_target_roles_links" ADD CONSTRAINT "profile_target_roles_links_option_id_roles_id_fk" FOREIGN KEY ("option_id") REFERENCES "public"."roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_deliveries" ADD CONSTRAINT "push_deliveries_subscription_id_push_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."push_subscriptions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "roles" ADD CONSTRAINT "roles_color_id_palette_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."palette"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stages" ADD CONSTRAINT "stages_color_id_palette_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."palette"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_list_options" ADD CONSTRAINT "user_list_options_list_id_user_lists_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."user_lists"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_list_options" ADD CONSTRAINT "user_list_options_color_id_palette_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."palette"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "application_stage_history_application_id_entered_at" ON "application_stage_history" USING btree ("application_id","entered_at");--> statement-breakpoint
CREATE INDEX "application_stage_history_stage_id" ON "application_stage_history" USING btree ("stage_id");--> statement-breakpoint
CREATE INDEX "applications_organization_id" ON "applications" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "applications_role_id" ON "applications" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "applications_stage_id" ON "applications" USING btree ("stage_id");--> statement-breakpoint
CREATE UNIQUE INDEX "blocks_series_unique" ON "blocks" USING btree ("series_id","series_day");--> statement-breakpoint
CREATE INDEX "blocks_color_id" ON "blocks" USING btree ("color_id");--> statement-breakpoint
CREATE INDEX "change_rows_change_seq" ON "change_rows" USING btree ("change_id","seq");--> statement-breakpoint
CREATE INDEX "changes_created_at" ON "changes" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "contact_application_links_unique" ON "contact_application_links" USING btree ("contact_id","application_id");--> statement-breakpoint
CREATE INDEX "contact_application_links_application_id" ON "contact_application_links" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "contact_application_links_role_id" ON "contact_application_links" USING btree ("role_id");--> statement-breakpoint
CREATE UNIQUE INDEX "contact_kinds_name_unique" ON "contact_kinds" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "contact_kinds_color_id" ON "contact_kinds" USING btree ("color_id");--> statement-breakpoint
CREATE UNIQUE INDEX "contact_organization_links_unique" ON "contact_organization_links" USING btree ("contact_id","organization_id");--> statement-breakpoint
CREATE INDEX "contact_organization_links_organization_id" ON "contact_organization_links" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "contact_organization_links_role_id" ON "contact_organization_links" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "contacts_kind_id" ON "contacts" USING btree ("kind_id");--> statement-breakpoint
CREATE UNIQUE INDEX "custom_field_definitions_label_unique" ON "custom_field_definitions" USING btree ("entity_type",lower("label"));--> statement-breakpoint
CREATE INDEX "custom_field_definitions_user_list_id" ON "custom_field_definitions" USING btree ("user_list_id");--> statement-breakpoint
CREATE UNIQUE INDEX "dashboard_single_row" ON "dashboard" USING btree ((true));--> statement-breakpoint
CREATE INDEX "external_calendar_events_calendar" ON "external_calendar_events" USING btree ("calendar_id");--> statement-breakpoint
CREATE INDEX "external_calendar_events_range" ON "external_calendar_events" USING btree ("start_at","end_at");--> statement-breakpoint
CREATE UNIQUE INDEX "external_calendars_url" ON "external_calendars" USING btree ("url");--> statement-breakpoint
CREATE INDEX "goal_ticks_goal_id" ON "goal_ticks" USING btree ("goal_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "goals_name_unique" ON "goals" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "hiring_roles_name_unique" ON "hiring_roles" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "hiring_roles_color_id" ON "hiring_roles" USING btree ("color_id");--> statement-breakpoint
CREATE UNIQUE INDEX "installed_starter_fields_key" ON "installed_starter_fields" USING btree ("entity_type","key");--> statement-breakpoint
CREATE INDEX "interactions_medium_id" ON "interactions" USING btree ("medium_id");--> statement-breakpoint
CREATE UNIQUE INDEX "interactions_applications_links_unique" ON "interactions_applications_links" USING btree ("record_id","target_id");--> statement-breakpoint
CREATE INDEX "interactions_applications_links_target_id" ON "interactions_applications_links" USING btree ("target_id");--> statement-breakpoint
CREATE UNIQUE INDEX "interactions_contacts_links_unique" ON "interactions_contacts_links" USING btree ("record_id","target_id");--> statement-breakpoint
CREATE INDEX "interactions_contacts_links_target_id" ON "interactions_contacts_links" USING btree ("target_id");--> statement-breakpoint
CREATE UNIQUE INDEX "interactions_organizations_links_unique" ON "interactions_organizations_links" USING btree ("record_id","target_id");--> statement-breakpoint
CREATE INDEX "interactions_organizations_links_target_id" ON "interactions_organizations_links" USING btree ("target_id");--> statement-breakpoint
CREATE UNIQUE INDEX "locations_name_unique" ON "locations" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "locations_color_id" ON "locations" USING btree ("color_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mediums_name_unique" ON "mediums" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "mediums_color_id" ON "mediums" USING btree ("color_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mentions_unique" ON "mentions" USING btree ("from_id","to_id");--> statement-breakpoint
CREATE INDEX "mentions_to_id" ON "mentions" USING btree ("to_id");--> statement-breakpoint
CREATE INDEX "notes_color_id" ON "notes" USING btree ("color_id");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_states_key" ON "notification_states" USING btree ("key");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_kinds_name_unique" ON "organization_kinds" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "organization_kinds_color_id" ON "organization_kinds" USING btree ("color_id");--> statement-breakpoint
CREATE INDEX "organizations_kind_id" ON "organizations" USING btree ("kind_id");--> statement-breakpoint
CREATE INDEX "organizations_location_id" ON "organizations" USING btree ("location_id");--> statement-breakpoint
CREATE UNIQUE INDEX "palette_name_unique" ON "palette" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "profile_single_row" ON "profile" USING btree ((true));--> statement-breakpoint
CREATE INDEX "profile_location_id" ON "profile" USING btree ("location_id");--> statement-breakpoint
CREATE UNIQUE INDEX "profile_target_locations_links_unique" ON "profile_target_locations_links" USING btree ("record_id","option_id");--> statement-breakpoint
CREATE INDEX "profile_target_locations_links_option_id" ON "profile_target_locations_links" USING btree ("option_id");--> statement-breakpoint
CREATE UNIQUE INDEX "profile_target_roles_links_unique" ON "profile_target_roles_links" USING btree ("record_id","option_id");--> statement-breakpoint
CREATE INDEX "profile_target_roles_links_option_id" ON "profile_target_roles_links" USING btree ("option_id");--> statement-breakpoint
CREATE UNIQUE INDEX "push_config_single_row" ON "push_config" USING btree ((true));--> statement-breakpoint
CREATE UNIQUE INDEX "push_deliveries_subscription_key_cause" ON "push_deliveries" USING btree ("subscription_id","key","cause");--> statement-breakpoint
CREATE INDEX "push_deliveries_delivered_at" ON "push_deliveries" USING btree ("delivered_at");--> statement-breakpoint
CREATE UNIQUE INDEX "push_subscriptions_endpoint" ON "push_subscriptions" USING btree ("endpoint");--> statement-breakpoint
CREATE UNIQUE INDEX "record_links_unique" ON "record_links" USING btree ("holder_id","field","target_id");--> statement-breakpoint
CREATE INDEX "record_links_target_id" ON "record_links" USING btree ("target_id");--> statement-breakpoint
CREATE UNIQUE INDEX "roles_name_unique" ON "roles" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "roles_color_id" ON "roles" USING btree ("color_id");--> statement-breakpoint
CREATE UNIQUE INDEX "saved_views_name_unique" ON "saved_views" USING btree ("entity_type",lower("name")) WHERE "saved_views"."key" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "saved_views_key_unique" ON "saved_views" USING btree ("entity_type","key");--> statement-breakpoint
CREATE UNIQUE INDEX "settings_single_row" ON "settings" USING btree ((true));--> statement-breakpoint
CREATE UNIQUE INDEX "stages_name_unique" ON "stages" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "stages_color_id" ON "stages" USING btree ("color_id");--> statement-breakpoint
CREATE INDEX "task_ticks_task_id" ON "task_ticks" USING btree ("task_id","created_at");--> statement-breakpoint
CREATE INDEX "task_ticks_created_at" ON "task_ticks" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "user_list_options_name_unique" ON "user_list_options" USING btree ("list_id",lower("name"));--> statement-breakpoint
CREATE INDEX "user_list_options_color_id" ON "user_list_options" USING btree ("color_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_lists_title_unique" ON "user_lists" USING btree (lower("title"));