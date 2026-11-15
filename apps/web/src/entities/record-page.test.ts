import { entityTypes, organizationType } from "@jobtracker/shared";
import { expect, test } from "vitest";
import { webKindPart } from "./fields/kinds";
import { recordPageFields } from "./record-page";

const keys = (fields: readonly { key: string }[]) => fields.map((field) => field.key);

test("an Organization's page: the name, its facts, the notes box, and the rest in the fields card", () => {
  const placed = recordPageFields(organizationType);

  expect(placed.name.key).toBe("name");
  expect(keys(placed.facts)).toEqual(["kind", "location"]);
  expect(placed.notes?.key).toBe("notes");
  expect(keys(placed.card)).toEqual(["industry", "size", "website", "linkedin"]);
});

test.each(entityTypes.map((type) => [type.slug, type] as const))("%s places each field once, in a place that fits its kind", (_slug, type) => {
  const placed = recordPageFields(type);
  const all = [placed.name, ...placed.facts, ...(placed.notes ? [placed.notes] : []), ...placed.card];

  expect(keys(all).sort()).toEqual(keys(type.fields).sort());
  expect(placed.notes === null || placed.notes.kind === "richText").toBe(true);
  expect(placed.facts.filter((field) => webKindPart(field).wide)).toEqual([]);
});
