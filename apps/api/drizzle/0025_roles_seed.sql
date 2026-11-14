-- Each default takes its Palette color by name, or the first color if that name is gone. No Palette, no defaults.
INSERT INTO "roles" ("name", "position", "color_id")
SELECT defaults.name, defaults.position, color.id
FROM (VALUES
  ('Engineer', 0, 'Blue'),
  ('Manager', 1, 'Violet'),
  ('Recruiter', 2, 'Teal'),
  ('Founder', 3, 'Amber')
) AS defaults (name, position, color)
CROSS JOIN LATERAL (
  SELECT "id" FROM "palette" ORDER BY ("name" = defaults.color) DESC, "position", "name" LIMIT 1
) AS color;
