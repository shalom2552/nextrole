import { expect, test } from "vitest";
import { article, capitalized, count, formatClock, formatClockRange, formatShortClock, formatShortClockRange, list, quote } from "./format.js";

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

test("a range over midnight shows two times and no dates", () => {
  const [start, end] = ["2026-12-10T23:00:00.000Z", "2026-12-11T00:30:00.000Z"];
  const range = formatClockRange(start, end, "UTC");
  expect(range.startsWith(formatClock(start, "UTC"))).toBe(true);
  expect(range.endsWith(formatClock(end, "UTC"))).toBe(true);
  expect(range).not.toMatch(/2026|12\/1/);
});

test("an article is an before a vowel and a otherwise, capitalized to start a sentence", () => {
  expect(article("organization")).toBe("an");
  expect(article("contact")).toBe("a");
  expect(article("Organization kind", { start: true })).toBe("An");
  expect(article("stage", { start: true })).toBe("A");
});

test("a short time range drops the minutes when both ends are on the hour, and is the full range otherwise", () => {
  const short = (start: string, end: string, timeZone = "UTC") => formatShortClockRange(start, end, timeZone).replace(/\s/g, " ");
  expect(short("2026-12-07T13:00:00.000Z", "2026-12-07T15:00:00.000Z")).toBe("1 – 3 PM");
  expect(short("2026-12-07T10:00:00.000Z", "2026-12-07T12:00:00.000Z")).toBe("10 AM – 12 PM");
  expect(short("2026-12-07T08:30:00.000Z", "2026-12-07T10:00:00.000Z")).toBe(formatClockRange("2026-12-07T08:30:00.000Z", "2026-12-07T10:00:00.000Z", "UTC").replace(/\s/g, " "));
  expect(short("2026-12-07T04:00:00.000Z", "2026-12-07T05:00:00.000Z", "Asia/Kolkata")).toBe(
    formatClockRange("2026-12-07T04:00:00.000Z", "2026-12-07T05:00:00.000Z", "Asia/Kolkata").replace(/\s/g, " "),
  );
  expect(short("2026-12-07T23:00:00.000Z", "2026-12-08T01:00:00.000Z")).toBe(formatClockRange("2026-12-07T23:00:00.000Z", "2026-12-08T01:00:00.000Z", "UTC").replace(/\s/g, " "));
});

test("a short clock drops the minutes on the hour, and is the full clock otherwise", () => {
  const short = (at: string, timeZone = "UTC") => formatShortClock(at, timeZone).replace(/\s/g, " ");
  expect(short("2026-12-07T07:00:00.000Z")).toBe("7 AM");
  expect(short("2026-12-07T12:00:00.000Z")).toBe("12 PM");
  expect(short("2026-12-07T07:15:00.000Z")).toBe(formatClock("2026-12-07T07:15:00.000Z", "UTC").replace(/\s/g, " "));
  expect(short("2026-12-07T04:00:00.000Z", "Asia/Kolkata")).toBe(formatClock("2026-12-07T04:00:00.000Z", "Asia/Kolkata").replace(/\s/g, " "));
});
