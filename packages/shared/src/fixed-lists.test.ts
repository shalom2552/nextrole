import { expect, test } from "vitest";
import { fixedLists } from "./fixed-lists.js";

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
