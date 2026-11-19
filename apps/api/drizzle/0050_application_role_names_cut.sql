-- Custom SQL migration file, put your code below! --
-- Option names hold at most 80 characters, and a list holding a longer one cannot be saved. A Role text that 0049 made
-- an option past that keeps its first 79 characters and "…"; two cut to the same name become one option.
CREATE TEMP TABLE "cut_roles" AS
SELECT "id", rtrim(left("name", 79)) || '…' AS "name"
FROM "roles"
WHERE char_length("name") > 80;--> statement-breakpoint
CREATE TEMP TABLE "kept_roles" AS
SELECT DISTINCT ON (lower("name")) "id", "name" FROM "cut_roles" ORDER BY lower("name"), "id";--> statement-breakpoint
UPDATE "applications" a SET "role_id" = k."id"
FROM "cut_roles" c JOIN "kept_roles" k ON lower(k."name") = lower(c."name")
WHERE a."role_id" = c."id" AND c."id" <> k."id";--> statement-breakpoint
DELETE FROM "roles" WHERE "id" IN (SELECT "id" FROM "cut_roles") AND "id" NOT IN (SELECT "id" FROM "kept_roles");--> statement-breakpoint
UPDATE "roles" r SET "name" = k."name" FROM "kept_roles" k WHERE r."id" = k."id";--> statement-breakpoint
DROP TABLE "kept_roles";--> statement-breakpoint
DROP TABLE "cut_roles";
