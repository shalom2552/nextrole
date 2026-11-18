-- Custom SQL migration file, put your code below! --
-- Applications' starter fields came with the migration that moved them off the Applications table, on every database,
-- so they count as installed: one the user has deleted since must not come back.
INSERT INTO "installed_starter_fields" ("entity_type", "key")
SELECT 'applications', v.key
FROM (VALUES ('location'), ('workMode'), ('salary'), ('source'), ('referrer'), ('referringOrganization'), ('posting')) AS v (key);
