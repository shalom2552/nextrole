import { expect, test } from "vitest";
import { copy } from "./copy/index.js";
import { fixedLists, interactionDirections, interactionKinds, stageCategories } from "./fixed-lists.js";

test("Stage categories are open, active, won, lost in order", () => {
  expect(stageCategories.values.map((entry) => entry.value)).toEqual(["open", "active", "won", "lost"]);
  expect(stageCategories.values.map((entry) => entry.label)).toEqual([copy.optionLists.fixed.stageCategories.open, copy.optionLists.fixed.stageCategories.active, copy.optionLists.fixed.stageCategories.won, copy.optionLists.fixed.stageCategories.lost]);
});

test("interaction kinds and directions are declared once", () => {
  expect(interactionKinds.values.map((entry) => entry.value)).toEqual(["message", "call", "meeting"]);
  expect(interactionDirections.values.map((entry) => entry.value)).toEqual(["outgoing", "incoming"]);
});

test("every fixed list has a unique slug, a title, a why line and unique values", () => {
  const slugs = fixedLists.map((list) => list.slug);
  expect(new Set(slugs).size).toBe(slugs.length);
  for (const list of fixedLists) {
    expect(list.title).not.toBe("");
    expect(list.why).not.toBe("");
    expect(list.values.length).toBeGreaterThan(0);
    const values = list.values.map((entry) => entry.value);
    expect(new Set(values).size).toBe(values.length);
  }
});
