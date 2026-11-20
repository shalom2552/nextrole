import { copy, count } from "@nextrole/shared";
import { expect, test } from "vitest";
import { lossText } from "./loss-text";

const applications = (n: number) => [{ type: "applications" as const, count: n }];
const application = copy.terms.application.sentence;

test("one record names a single dependent without a number", () => {
  const text = lossText({ removedFrom: 0, deleted: applications(1) });
  expect(text).toBe(copy.records.delete.deletedToo(true, [application.one]));
  expect(text).not.toMatch(/\d/);
});

test("one record counts several dependents and the records it is removed from", () => {
  const text = lossText({ removedFrom: 2, deleted: applications(3) });
  expect(text).toBe(
    `${copy.records.delete.deletedToo(true, [count(3, application)])} ${copy.records.delete.removedFromOne(2)}`,
  );
});

test("several records count their dependents together", () => {
  expect(lossText({ removedFrom: 0, deleted: applications(1) }, 2)).toBe(
    copy.records.delete.deletedToo(false, [count(1, application)]),
  );
  expect(lossText({ removedFrom: 0, deleted: applications(3) }, 2)).toBe(
    copy.records.delete.deletedToo(false, [count(3, application)]),
  );
});

// A record linked to two of the set is counted once per link, so a number could overstate it.
test("several records say they are removed from others without a number", () => {
  const text = lossText({ removedFrom: 4, deleted: [] }, 3);
  expect(text).toBe(copy.records.delete.removedFromMany);
  expect(text).not.toMatch(/\d/);
});

test("nothing else lost says nothing", () => {
  expect(lossText({ removedFrom: 0, deleted: [] })).toBeNull();
  expect(lossText({ removedFrom: 0, deleted: applications(0) }, 2)).toBeNull();
});
