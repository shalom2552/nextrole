-- Custom SQL migration file, put your code below! --
-- Each default takes its Palette color by name, or the first color if that name is gone. No Palette, no defaults.
INSERT INTO "hiring_roles" ("name", "position", "color_id")
SELECT defaults.name, defaults.position, color.id
FROM (VALUES
  ('Recruiter', 0, 'Blue'),
  ('Hiring manager', 1, 'Violet'),
  ('Interviewer', 2, 'Green')
) AS defaults (name, position, color)
CROSS JOIN LATERAL (
  SELECT "id" FROM "palette" ORDER BY ("name" = defaults.color) DESC, "position", "name" LIMIT 1
) AS color;
