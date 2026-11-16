-- Custom SQL migration file, put your code below! --
-- Each default takes its Palette color by name, or the first color if that name is gone. No Palette, no defaults.
INSERT INTO "stages" ("name", "position", "category", "color_id")
SELECT defaults.name, defaults.position, defaults.category, color.id
FROM (VALUES
  ('Wishlist', 0, 'open', 'Gray'),
  ('Applied', 1, 'active', 'Blue'),
  ('Screening', 2, 'active', 'Cyan'),
  ('Interviewing', 3, 'active', 'Indigo'),
  ('Offer', 4, 'active', 'Violet'),
  ('Accepted', 5, 'won', 'Green'),
  ('Rejected', 6, 'lost', 'Red'),
  ('Ghosted', 7, 'lost', 'Gray'),
  ('Withdrawn', 8, 'lost', 'Amber'),
  ('Declined', 9, 'lost', 'Orange')
) AS defaults (name, position, category, color)
CROSS JOIN LATERAL (
  SELECT "id" FROM "palette" ORDER BY ("name" = defaults.color) DESC, "position", "name" LIMIT 1
) AS color;
