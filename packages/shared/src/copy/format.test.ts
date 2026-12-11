import { expect, test } from "vitest";
import { article, capitalized, count, formatClock, formatClockRange, formatClockRangeParts, list, quote } from "./format.js";

const records = { one: "record", many: "records" };

test("a user's text is set in curly quotes", () => {
  expect(quote("Acme")).toBe("“Acme”");
});

test("a count takes the one form for 1 and the many form otherwise", () => {
  expect(count(1, records)).toBe("1 record");
  expect(count(0, records)).toBe("0 records");
  expect(count(3, records)).toBe("3 records");
});

test.each([
  [["Acme"], "and", "Acme"],
  [["2 records", "1 link"], "and", "2 records and 1 link"],
  [["won", "lost"], "or", "won or lost"],
  [["active", "won", "lost"], "or", "active, won, or lost"],
  [["open", "active", "won", "lost"], "or", "open, active, won, or lost"],
] as const)("a list of %j joined with %s reads %s, a comma before the last of three or more", (items, joiner, expected) => {
  expect(list(items, joiner)).toBe(expected);
});

test("a name that starts a sentence takes a capital on its first letter only", () => {
  expect(capitalized("hiring role")).toBe("Hiring role");
  expect(capitalized("List")).toBe("List");
});

test("a range over midnight shows two times and no dates, split after its start", () => {
  const [start, end] = ["2026-12-10T23:00:00.000Z", "2026-12-11T00:30:00.000Z"];
  const [from, rest] = formatClockRangeParts(start, end, "UTC");
  expect(from).toBe(formatClock(start, "UTC"));
  expect(rest.endsWith(formatClock(end, "UTC"))).toBe(true);
  expect(formatClockRange(start, end, "UTC")).toBe(from + rest);
  expect(from + rest).not.toMatch(/2026|12\/1/);
});

test("an article is an before a vowel and a otherwise, capitalized to start a sentence", () => {
  expect(article("organization")).toBe("an");
  expect(article("contact")).toBe("a");
  expect(article("Organization kind", { start: true })).toBe("An");
  expect(article("stage", { start: true })).toBe("A");
});

test("a time range splits after its start, so the two parts read as the whole range", () => {
  const cases = [
    ["2026-12-07T08:00:00.000Z", "2026-12-07T10:00:00.000Z"],
    ["2026-12-07T11:00:00.000Z", "2026-12-07T13:30:00.000Z"],
    ["2026-12-07T09:00:00.000Z", "2026-12-07T09:00:00.000Z"],
  ] as const;
  for (const [start, end] of cases) {
    const [from, rest] = formatClockRangeParts(start, end, "UTC");
    expect(from + rest).toBe(formatClockRange(start, end, "UTC"));
    expect(from).not.toBe("");
  }
  const [from, rest] = formatClockRangeParts(cases[0][0], cases[0][1], "UTC");
  expect(rest.trim()).not.toBe("");
  expect(formatClockRange(cases[0][0], cases[0][1], "UTC").startsWith(from)).toBe(true);
  expect(from).not.toContain("10");
});
