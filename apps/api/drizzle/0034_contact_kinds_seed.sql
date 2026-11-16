-- Custom SQL migration file, put your code below! --
-- Each default takes its Palette color by name, or the first color if that name is gone. No Palette, no defaults.
INSERT INTO "contact_kinds" ("name", "position", "color_id")
SELECT defaults.name, defaults.position, color.id
FROM (VALUES
  ('Friend', 0, 'Pink'),
  ('Recruiter', 1, 'Blue'),
  ('HR', 2, 'Teal'),
  ('Engineer', 3, 'Green'),
  ('Hiring manager', 4, 'Violet')
) AS defaults (name, position, color)
CROSS JOIN LATERAL (
  SELECT "id" FROM "palette" ORDER BY ("name" = defaults.color) DESC, "position", "name" LIMIT 1
) AS color;
