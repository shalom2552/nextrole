-- Custom SQL migration file, put your code below! --
-- Referring organization is no longer an Application starter field. 0044 makes it on every database, a fresh one too,
-- so it goes here with its values. Matched as 0044 made it: one the user renamed or retyped stays. Its install record
-- goes too, since nothing declares that key now.
WITH dropped AS (
  DELETE FROM "custom_field_definitions"
  WHERE "entity_type" = 'applications' AND "label" = 'Referring organization' AND "kind" = 'relation'
  RETURNING "id"
)
UPDATE "applications" SET "custom" = "applications"."custom" - dropped."id"::text
FROM dropped
WHERE "applications"."custom" ? dropped."id"::text;--> statement-breakpoint
DELETE FROM "installed_starter_fields" WHERE "entity_type" = 'applications' AND "key" = 'referringOrganization';
