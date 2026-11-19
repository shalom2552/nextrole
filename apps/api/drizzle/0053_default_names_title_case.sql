-- Custom SQL migration file, put your code below! --
-- Names the app gave now take title capitals, and "How we met" reads "How You Met" (copy/starter.ts). A name changes
-- only where it still reads exactly as the app wrote it: one the user changed, even only in case, is theirs and stays.
-- Labels, list titles and option names are unique ignoring case, so only "How You Met" can clash: where the type or the
-- user lists already have that name, the old one stays rather than touch the user's. Options are matched within a list
-- that still has the app's title, before the titles change.
UPDATE "user_list_options" o SET "name" = v.new_name, "updated_at" = now()
FROM "user_lists" l, (VALUES
  ('How we met', 'Former colleague', 'Former Colleague'),
  ('How we met', 'Friend of a friend', 'Friend of a Friend'),
  ('How we met', 'Online community', 'Online Community'),
  ('Employment types', 'Full-time', 'Full-Time'),
  ('Employment types', 'Part-time', 'Part-Time')
) AS v (list_title, old_name, new_name)
WHERE o."list_id" = l."id" AND l."title" = v.list_title AND o."name" = v.old_name;--> statement-breakpoint
UPDATE "user_lists" l SET "title" = v.new_name, "updated_at" = now()
FROM (VALUES
  ('Company sizes', 'Company Sizes'),
  ('Tech stack', 'Tech Stack'),
  ('How we met', 'How You Met'),
  ('Work modes', 'Work Modes'),
  ('Source channels', 'Source Channels'),
  ('Employment types', 'Employment Types')
) AS v (old_name, new_name)
WHERE l."title" = v.old_name
  AND NOT EXISTS (SELECT 1 FROM "user_lists" other WHERE other."id" <> l."id" AND lower(other."title") = lower(v.new_name));--> statement-breakpoint
UPDATE "custom_field_definitions" d SET "label" = v.new_name, "updated_at" = now()
FROM (VALUES
  ('organizations', 'Careers page', 'Careers Page'),
  ('organizations', 'Tech stack', 'Tech Stack'),
  ('contacts', 'How we met', 'How You Met'),
  ('contacts', 'Introduced by', 'Introduced By'),
  ('applications', 'Work mode', 'Work Mode'),
  ('applications', 'Referred by', 'Referred By'),
  ('applications', 'Employment type', 'Employment Type')
) AS v (entity_type, old_name, new_name)
WHERE d."entity_type" = v.entity_type AND d."label" = v.old_name
  AND NOT EXISTS (
    SELECT 1 FROM "custom_field_definitions" other
    WHERE other."entity_type" = v.entity_type AND other."id" <> d."id" AND lower(other."label") = lower(v.new_name)
  );--> statement-breakpoint
UPDATE "organization_kinds" SET "name" = 'Academy/Bootcamp', "updated_at" = now() WHERE "name" = 'Academy/bootcamp';--> statement-breakpoint
UPDATE "organization_kinds" SET "name" = 'Recruiting Agency', "updated_at" = now() WHERE "name" = 'Recruiting agency';--> statement-breakpoint
UPDATE "contact_kinds" SET "name" = 'Hiring Manager', "updated_at" = now() WHERE "name" = 'Hiring manager';--> statement-breakpoint
UPDATE "hiring_roles" SET "name" = 'Hiring Manager', "updated_at" = now() WHERE "name" = 'Hiring manager';
