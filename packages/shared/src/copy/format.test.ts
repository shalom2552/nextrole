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

test("a list joins its items with and or or, with a comma before the last of three or more", () => {
  expect(list(["Acme"], "and")).toBe("Acme");
  expect(list(["2 records", "1 link"], "and")).toBe("2 records and 1 link");
  expect(list(["open", "active", "won", "lost"], "or")).toBe("open, active, won, or lost");
});

test("two items joined with or take no comma, three take one before or", () => {
  expect(list(["won", "lost"], "or")).toBe("won or lost");
  expect(list(["active", "won", "lost"], "or")).toBe("active, won, or lost");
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
