-- Custom SQL migration file, put your code below! --
-- An Application's Role picks from the Roles list. Each distinct Role text (trimmed, ignoring case) becomes an option
-- unless the list has one of that name, after its last option in A to Z order, each with the next Palette color in turn;
-- an empty Palette leaves the color null and fails the migration rather than dropping the text. A blank Role becomes
-- no Role.
ALTER TABLE "applications" ADD COLUMN "role_id" uuid;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "applications_role_id" ON "applications" USING btree ("role_id");--> statement-breakpoint
INSERT INTO "roles" ("name", "position", "color_id")
SELECT added.name, last.position + added.n, (
  SELECT "id" FROM "palette" ORDER BY "position", "name"
  OFFSET (last.options + added.n) % GREATEST((SELECT count(*) FROM "palette"), 1) LIMIT 1
)
FROM (
  SELECT min(btrim("role")) AS name, (row_number() OVER (ORDER BY lower(btrim("role"))) - 1)::integer AS n
  FROM "applications"
  WHERE btrim("role") <> '' AND lower(btrim("role")) NOT IN (SELECT lower("name") FROM "roles")
  GROUP BY lower(btrim("role"))
) AS added
CROSS JOIN (SELECT coalesce(max("position") + 1, 0) AS position, count(*)::integer AS options FROM "roles") AS last;--> statement-breakpoint
UPDATE "applications" SET "role_id" = "roles"."id"
FROM "roles"
WHERE lower(btrim("applications"."role")) = lower("roles"."name");--> statement-breakpoint
ALTER TABLE "applications" DROP COLUMN "role";
