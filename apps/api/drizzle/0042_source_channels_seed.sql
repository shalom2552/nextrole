-- Custom SQL migration file, put your code below! --
-- Each default takes its Palette color by name, or the first color if that name is gone. No Palette, no defaults.
INSERT INTO "source_channels" ("name", "position", "color_id")
SELECT defaults.name, defaults.position, color.id
FROM (VALUES
  ('Referral', 0, 'Green'),
  ('LinkedIn', 1, 'Blue'),
  ('Academy', 2, 'Violet'),
  ('Agency', 3, 'Orange'),
  ('Direct', 4, 'Teal'),
  ('Meetup', 5, 'Pink')
) AS defaults (name, position, color)
CROSS JOIN LATERAL (
  SELECT "id" FROM "palette" ORDER BY ("name" = defaults.color) DESC, "position", "name" LIMIT 1
) AS color;
