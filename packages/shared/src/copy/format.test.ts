import { expect, test } from "vitest";
import { article, capitalized, count, list, quote } from "./format.js";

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

test("an article is an before a vowel and a otherwise, capitalized to start a sentence", () => {
  expect(article("organization")).toBe("an");
  expect(article("contact")).toBe("a");
  expect(article("Organization kind", { start: true })).toBe("An");
  expect(article("stage", { start: true })).toBe("A");
});
