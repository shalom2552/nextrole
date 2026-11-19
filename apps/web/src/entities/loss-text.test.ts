import { expect, test } from "vitest";
import { lossText } from "./loss-text";

const applications = (count: number) => [{ type: "applications" as const, count }];

test("one record names a single dependent without a number", () => {
  const text = lossText({ removedFrom: 0, deleted: applications(1) });
  expect(text).toMatch(/^Its application\b/);
  expect(text).not.toMatch(/\d/);
});

test("one record counts several dependents and the records it is removed from", () => {
  const text = lossText({ removedFrom: 2, deleted: applications(3) });
  expect(text).toMatch(/^Its 3 applications\b/);
  expect(text).toMatch(/2 records/);
});

test("several records count their dependents together", () => {
  expect(lossText({ removedFrom: 0, deleted: applications(1) }, 2)).toMatch(/^Their 1 application\b/);
  expect(lossText({ removedFrom: 0, deleted: applications(3) }, 2)).toMatch(/^Their 3 applications\b/);
});

// A record linked to two of the set is counted once per link, so a number could overstate it.
test("several records say they are removed from others without a number", () => {
  const text = lossText({ removedFrom: 4, deleted: [] }, 3);
  expect(text).toMatch(/^They\b/);
  expect(text).not.toMatch(/\d/);
});

test("nothing else lost says nothing", () => {
  expect(lossText({ removedFrom: 0, deleted: [] })).toBeNull();
  expect(lossText({ removedFrom: 0, deleted: applications(0) }, 2)).toBeNull();
});
