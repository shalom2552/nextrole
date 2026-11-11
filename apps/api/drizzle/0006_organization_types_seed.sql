-- Custom SQL migration file, put your code below! --
-- Each default takes its Palette color by name, or the first color if that name is gone. No Palette, no defaults.
INSERT INTO "organization_types" ("name", "position", "can_employ", "color_id")
SELECT defaults.name, defaults.position, defaults.can_employ, color.id
FROM (VALUES
  ('Employer', 0, true, 'Blue'),
  ('Academy/bootcamp', 1, false, 'Green'),
  ('Course', 2, false, 'Teal'),
  ('Association', 3, false, 'Amber'),
  ('Recruiting agency', 4, false, 'Violet')
) AS defaults (name, position, can_employ, color)
CROSS JOIN LATERAL (
  SELECT "id" FROM "palette" ORDER BY ("name" = defaults.color) DESC, "position", "name" LIMIT 1
) AS color;
