-- Custom SQL migration file, put your code below! --
-- An Application's built-in fields are Organization, Role, Stage and Notes. Its other fields become ordinary custom
-- fields that come preinstalled, holding the values the columns held, and their two lists become user lists that keep
-- their option ids. Saved views naming the old keys name the new fields instead.
DO $$
DECLARE taken text;
BEGIN
  SELECT "label" INTO taken FROM "custom_field_definitions"
  WHERE "entity_type" = 'applications'
    AND lower("label") IN ('location', 'work mode', 'salary', 'source', 'referred by', 'referring organization', 'posting')
  LIMIT 1;
  IF taken IS NOT NULL THEN
    RAISE EXCEPTION 'Rename the Applications field "%" first: this migration adds an Applications field of that name.', taken;
  END IF;
  SELECT "title" INTO taken FROM "user_lists" WHERE lower("title") IN ('work modes', 'source channels') LIMIT 1;
  IF taken IS NOT NULL THEN
    RAISE EXCEPTION 'Rename the list "%" first: this migration adds a list of that name.', taken;
  END IF;
END $$;--> statement-breakpoint
CREATE TEMP TABLE "moved_lists" AS
SELECT v.slug, uuidv7() AS id, v.title
FROM (VALUES ('work-modes', 'Work modes'), ('source-channels', 'Source channels')) AS v (slug, title);--> statement-breakpoint
INSERT INTO "user_lists" ("id", "title") SELECT "id", "title" FROM "moved_lists";--> statement-breakpoint
INSERT INTO "user_list_options" ("id", "created_at", "updated_at", "list_id", "name", "position", "color_id")
SELECT o."id", o."created_at", o."updated_at", l."id", o."name", o."position", o."color_id"
FROM "work_modes" o JOIN "moved_lists" l ON l.slug = 'work-modes'
UNION ALL
SELECT o."id", o."created_at", o."updated_at", l."id", o."name", o."position", o."color_id"
FROM "source_channels" o JOIN "moved_lists" l ON l.slug = 'source-channels';--> statement-breakpoint
-- The user's own fields that pick either list keep it, now as a user list.
UPDATE "custom_field_definitions" d SET "settings" = jsonb_set(d."settings", '{list}', to_jsonb(l.id::text)), "user_list_id" = l.id
FROM "moved_lists" l
WHERE d."kind" = 'list' AND d."settings" ->> 'list' = l.slug;--> statement-breakpoint
CREATE TEMP TABLE "moved_fields" AS
SELECT v.key, uuidv7() AS id, v.n, v.label, v.kind, v.show_in_table, l.id AS user_list_id,
  CASE
    WHEN v.kind = 'list' THEN jsonb_build_object('list', coalesce(l.id::text, v.list), 'several', false)
    WHEN v.kind = 'relation' THEN jsonb_build_object('target', v.target, 'several', false)
    ELSE '{}'::jsonb
  END AS settings
FROM (VALUES
  ('location', 0, 'Location', 'list', true, 'locations', NULL),
  ('workMode', 1, 'Work mode', 'list', true, 'work-modes', NULL),
  ('salary', 2, 'Salary', 'salary', true, NULL, NULL),
  ('source', 3, 'Source', 'list', true, 'source-channels', NULL),
  ('referrer', 4, 'Referred by', 'relation', true, NULL, 'contacts'),
  ('referringOrganization', 5, 'Referring organization', 'relation', false, NULL, 'organizations'),
  ('posting', 6, 'Posting', 'url', false, NULL, NULL)
) AS v (key, n, label, kind, show_in_table, list, target)
LEFT JOIN "moved_lists" l ON l.slug = v.list;--> statement-breakpoint
INSERT INTO "custom_field_definitions" ("id", "entity_type", "label", "position", "show_in_table", "kind", "settings", "user_list_id")
SELECT f.id, 'applications', f.label, last.position + f.n, f.show_in_table, f.kind, f.settings, f.user_list_id
FROM "moved_fields" f
CROSS JOIN (SELECT coalesce(max("position") + 1, 0) AS position FROM "custom_field_definitions" WHERE "entity_type" = 'applications') AS last;--> statement-breakpoint
UPDATE "applications" SET "custom" = "custom" || jsonb_strip_nulls(jsonb_build_object(
  (SELECT id::text FROM "moved_fields" WHERE key = 'location'), "location_id",
  (SELECT id::text FROM "moved_fields" WHERE key = 'workMode'), "work_mode_id",
  (SELECT id::text FROM "moved_fields" WHERE key = 'salary'),
    CASE WHEN "salary_amount" IS NULL THEN NULL ELSE jsonb_build_object('amount', "salary_amount", 'period', "salary_period") END,
  (SELECT id::text FROM "moved_fields" WHERE key = 'source'), "source_id",
  (SELECT id::text FROM "moved_fields" WHERE key = 'referrer'), "referrer_id",
  (SELECT id::text FROM "moved_fields" WHERE key = 'referringOrganization'), "referring_organization_id",
  (SELECT id::text FROM "moved_fields" WHERE key = 'posting'), nullif("posting", '')
))
WHERE num_nonnulls("location_id", "work_mode_id", "salary_amount", "source_id", "referrer_id", "referring_organization_id", "posting") > 0;--> statement-breakpoint
UPDATE "saved_views" v SET "state" = v."state"
  || CASE WHEN jsonb_typeof(v."state" -> 'columns') = 'array' THEN jsonb_build_object('columns', (
    SELECT coalesce(jsonb_agg(coalesce(to_jsonb(f.id::text), c.value) ORDER BY c.ord), '[]'::jsonb)
    FROM jsonb_array_elements(v."state" -> 'columns') WITH ORDINALITY AS c (value, ord)
    LEFT JOIN "moved_fields" f ON to_jsonb(f.key) = c.value
  )) ELSE '{}'::jsonb END
  || CASE WHEN jsonb_typeof(v."state" -> 'filters') = 'array' THEN jsonb_build_object('filters', (
    SELECT coalesce(jsonb_agg(CASE WHEN f.id IS NULL THEN c.value ELSE jsonb_set(c.value, '{field}', to_jsonb(f.id::text)) END ORDER BY c.ord), '[]'::jsonb)
    FROM jsonb_array_elements(v."state" -> 'filters') WITH ORDINALITY AS c (value, ord)
    LEFT JOIN "moved_fields" f ON f.key = c.value ->> 'field'
  )) ELSE '{}'::jsonb END
  || coalesce((SELECT jsonb_build_object('sort', jsonb_set(v."state" -> 'sort', '{field}', to_jsonb(f.id::text))) FROM "moved_fields" f WHERE f.key = v."state" -> 'sort' ->> 'field'), '{}'::jsonb)
  || coalesce((SELECT jsonb_build_object('group', f.id::text) FROM "moved_fields" f WHERE f.key = v."state" ->> 'group'), '{}'::jsonb)
WHERE v."entity_type" = 'applications';--> statement-breakpoint
DROP TABLE "moved_fields";--> statement-breakpoint
DROP TABLE "moved_lists";--> statement-breakpoint
ALTER TABLE "applications" DROP CONSTRAINT "applications_salary_period_known";--> statement-breakpoint
ALTER TABLE "applications" DROP CONSTRAINT "applications_salary_pair";--> statement-breakpoint
ALTER TABLE "applications" DROP CONSTRAINT "applications_location_id_locations_id_fk";--> statement-breakpoint
ALTER TABLE "applications" DROP CONSTRAINT "applications_work_mode_id_work_modes_id_fk";--> statement-breakpoint
ALTER TABLE "applications" DROP CONSTRAINT "applications_source_id_source_channels_id_fk";--> statement-breakpoint
ALTER TABLE "applications" DROP CONSTRAINT "applications_referrer_id_contacts_id_fk";--> statement-breakpoint
ALTER TABLE "applications" DROP CONSTRAINT "applications_referring_organization_id_organizations_id_fk";--> statement-breakpoint
DROP INDEX "applications_location_id";--> statement-breakpoint
DROP INDEX "applications_work_mode_id";--> statement-breakpoint
DROP INDEX "applications_source_id";--> statement-breakpoint
DROP INDEX "applications_referrer_id";--> statement-breakpoint
DROP INDEX "applications_referring_organization_id";--> statement-breakpoint
ALTER TABLE "applications" DROP COLUMN "location_id";--> statement-breakpoint
ALTER TABLE "applications" DROP COLUMN "work_mode_id";--> statement-breakpoint
ALTER TABLE "applications" DROP COLUMN "source_id";--> statement-breakpoint
ALTER TABLE "applications" DROP COLUMN "referrer_id";--> statement-breakpoint
ALTER TABLE "applications" DROP COLUMN "referring_organization_id";--> statement-breakpoint
ALTER TABLE "applications" DROP COLUMN "salary_amount";--> statement-breakpoint
ALTER TABLE "applications" DROP COLUMN "salary_period";--> statement-breakpoint
ALTER TABLE "applications" DROP COLUMN "posting";--> statement-breakpoint
DROP TABLE "source_channels";--> statement-breakpoint
DROP TABLE "work_modes";
