-- Custom SQL migration file, put your code below! --
-- One option per distinct trimmed location (names are unique ignoring case), colored through the Palette in turn.
-- An empty Palette leaves the color null and fails the migration rather than dropping the text.
INSERT INTO "locations" ("name", "position", "color_id")
SELECT distinct_locations.name, distinct_locations.position, (
  SELECT "id" FROM "palette" ORDER BY "position", "name"
  OFFSET distinct_locations.position % GREATEST((SELECT count(*) FROM "palette"), 1) LIMIT 1
)
FROM (
  SELECT min(btrim("location")) AS name, (row_number() OVER (ORDER BY lower(btrim("location"))) - 1)::integer AS position
  FROM "organizations"
  WHERE btrim("location") <> ''
  GROUP BY lower(btrim("location"))
) AS distinct_locations;
--> statement-breakpoint
UPDATE "organizations" SET "location_id" = "locations"."id"
FROM "locations"
WHERE lower(btrim("organizations"."location")) = lower("locations"."name");
