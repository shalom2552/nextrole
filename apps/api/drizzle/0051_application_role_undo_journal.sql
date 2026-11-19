-- Custom SQL migration file, put your code below! --
-- The undo journal holds Applications as they were before 0049, with their Role as text and no "role_id", so undoing a
-- change made then would put an Application back with no Role. Each held text takes the Role 0049 and 0050 would give
-- it (trimmed, ignoring case, cut past 80 characters). A text no Role has (its Application was deleted, or its Role
-- changed, before 0049) is added as 0049 adds one, when a change that can still be undone (24 hours) holds it.
CREATE TEMP TABLE "held_roles" AS
SELECT
  s."role",
  CASE WHEN char_length(btrim(s."role")) > 80 THEN rtrim(left(btrim(s."role"), 79)) || '…' ELSE btrim(s."role") END AS "name",
  bool_or(c."created_at" >= now() - interval '24 hours') AS "undoable"
FROM "change_rows" r
JOIN "changes" c ON c."id" = r."change_id"
CROSS JOIN LATERAL (VALUES (r."before"->>'role'), (r."after"->>'role')) AS s("role")
WHERE r."table_name" = 'applications' AND btrim(s."role") <> ''
GROUP BY s."role";--> statement-breakpoint
INSERT INTO "roles" ("name", "position", "color_id")
SELECT added.name, last.position + added.n, (
  SELECT "id" FROM "palette" ORDER BY "position", "name"
  OFFSET (last.options + added.n) % GREATEST((SELECT count(*) FROM "palette"), 1) LIMIT 1
)
FROM (
  SELECT min("name") AS name, (row_number() OVER (ORDER BY lower("name")) - 1)::integer AS n
  FROM "held_roles"
  WHERE "undoable" AND lower("name") NOT IN (SELECT lower("name") FROM "roles")
  GROUP BY lower("name")
) AS added
CROSS JOIN (SELECT coalesce(max("position") + 1, 0) AS position, count(*)::integer AS options FROM "roles") AS last;--> statement-breakpoint
CREATE TEMP TABLE "held_role_ids" AS
SELECT h."role", o."id" FROM "held_roles" h JOIN "roles" o ON lower(o."name") = lower(h."name");--> statement-breakpoint
UPDATE "change_rows" r SET
  "before" = CASE WHEN r."before" ? 'role'
    THEN (r."before" - 'role') || jsonb_build_object('role_id', (SELECT h."id" FROM "held_role_ids" h WHERE h."role" = r."before"->>'role'))
    ELSE r."before" END,
  "after" = CASE WHEN r."after" ? 'role'
    THEN (r."after" - 'role') || jsonb_build_object('role_id', (SELECT h."id" FROM "held_role_ids" h WHERE h."role" = r."after"->>'role'))
    ELSE r."after" END
WHERE r."table_name" = 'applications' AND (r."before" ? 'role' OR r."after" ? 'role');--> statement-breakpoint
DROP TABLE "held_role_ids";--> statement-breakpoint
DROP TABLE "held_roles";
