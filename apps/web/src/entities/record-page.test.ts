import { entityTypes, organizationType } from "@nextrole/shared";
import { expect, test } from "vitest";
import { webKindPart } from "./fields/kinds";
import { recordPageFields } from "./record-page";

const keys = (fields: readonly { key: string }[]) => fields.map((field) => field.key);

test("an Organization's page: the name, its facts and the notes box; its built-in fields leave the card to custom ones", () => {
  const placed = recordPageFields(organizationType);

  expect(placed.name.key).toBe("name");
  expect(keys(placed.facts)).toEqual(["kind", "location"]);
  expect(placed.notes?.key).toBe("notes");
  expect(keys(placed.card)).toEqual([]);
});

test.each(entityTypes.map((type) => [type.slug, type] as const))("%s places each field once, in a place that fits its kind, or hides it on purpose", (_slug, type) => {
  const placed = recordPageFields(type);
  const hiddenKeys: readonly string[] = type.recordPage.hidden ?? [];
  const hidden = type.fields.filter((field) => hiddenKeys.includes(field.key));
  const all = [placed.name, ...placed.facts, ...placed.switches, ...(placed.notes ? [placed.notes] : []), ...placed.fieldCards, ...placed.panelCards, ...placed.card, ...hidden];

  expect(keys(all).sort()).toEqual(keys(type.fields).sort());
  expect(placed.notes === null || placed.notes.kind === "richText").toBe(true);
  expect(placed.facts.length === 1 || placed.facts.every((field) => !webKindPart(field).wide)).toBe(true);
  expect(placed.tint === null || (placed.tint.kind === "singleOption" && [...placed.facts, ...placed.card].includes(placed.tint))).toBe(true);
  expect(placed.switches.every((field) => field.kind === "fixedOption")).toBe(true);
});
