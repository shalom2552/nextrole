-- Kind is now one option. Two organizations held two; the user chose which to keep, any other tie goes to the first by list position.
UPDATE "organizations" SET "kind_id" = picked."option_id"
FROM (
  SELECT DISTINCT ON (l."record_id") l."record_id", l."option_id"
  FROM "organizations_kind_links" l
  JOIN "organizations" o ON o."id" = l."record_id"
  JOIN "organization_kinds" k ON k."id" = l."option_id"
  ORDER BY l."record_id",
    (o."name" = 'Aster Mobility' AND k."name" = 'Employer') OR (o."name" = 'Fullstack Foundry' AND k."name" = 'Academy') DESC,
    k."position"
) AS picked
WHERE "organizations"."id" = picked."record_id";
--> statement-breakpoint
DELETE FROM "change_rows" WHERE "table_name" = 'organizations_kind_links';
