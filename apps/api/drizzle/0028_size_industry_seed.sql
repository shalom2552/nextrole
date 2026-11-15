-- Each default takes its Palette color by name, or the first color if that name is gone. No Palette, no defaults.
INSERT INTO "company_sizes" ("name", "position", "color_id")
SELECT defaults.name, defaults.position, color.id
FROM (VALUES
  ('1-10', 0, 'Gray'),
  ('11-50', 1, 'Blue'),
  ('51-200', 2, 'Teal'),
  ('201-500', 3, 'Green'),
  ('501-1,000', 4, 'Amber'),
  ('1,001-5,000', 5, 'Pink'),
  ('5,000+', 6, 'Violet')
) AS defaults (name, position, color)
CROSS JOIN LATERAL (
  SELECT "id" FROM "palette" ORDER BY ("name" = defaults.color) DESC, "position", "name" LIMIT 1
) AS color;
--> statement-breakpoint
INSERT INTO "industries" ("name", "position", "color_id")
SELECT defaults.name, defaults.position, color.id
FROM (VALUES
  ('Software', 0, 'Blue'),
  ('Finance', 1, 'Green'),
  ('Healthcare', 2, 'Pink'),
  ('Education', 3, 'Amber'),
  ('Retail', 4, 'Teal'),
  ('Manufacturing', 5, 'Gray'),
  ('Consulting', 6, 'Violet'),
  ('Media', 7, 'Indigo'),
  ('Government', 8, 'Gray'),
  ('Nonprofit', 9, 'Green'),
  ('Telecom', 10, 'Blue'),
  ('Energy', 11, 'Amber')
) AS defaults (name, position, color)
CROSS JOIN LATERAL (
  SELECT "id" FROM "palette" ORDER BY ("name" = defaults.color) DESC, "position", "name" LIMIT 1
) AS color;
