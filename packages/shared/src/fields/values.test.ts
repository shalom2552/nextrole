import { expect, test } from "vitest";
import type { FieldDefinition } from "../entity-types.js";
import { parseFieldValue, webAddress } from "./values.js";

const methods: FieldDefinition = { key: "methods", label: "Contact methods", kind: "labeledValues", list: "palette" };
const a = "0190a1b2-0000-7000-8000-000000000001";
const b = "0190a1b2-0000-7000-8000-000000000002";
const rowId = "0190a1b2-0000-7000-8000-0000000000a1";
const rowId2 = "0190a1b2-0000-7000-8000-0000000000a2";

const fails = (input: unknown, message: string) =>
  expect(parseFieldValue(methods, input)).toEqual({ ok: false, message });

test("a missing labeled values field reads as an empty list", () => {
  expect(parseFieldValue(methods, undefined)).toEqual({ ok: true, value: [] });
  expect(parseFieldValue(methods, null)).toEqual({ ok: true, value: [] });
});

test("labeled values keep order, trim values and include an id only when given", () => {
  expect(
    parseFieldValue(methods, [
      { option: b, value: "  @noa  " },
      { id: rowId, option: a, value: "+1 555 123 4567" },
    ]),
  ).toEqual({
    ok: true,
    value: [
      { option: b, value: "@noa" },
      { id: rowId, option: a, value: "+1 555 123 4567" },
    ],
  });
});

test("unknown keys on a row are dropped", () => {
  expect(parseFieldValue(methods, [{ option: a, value: "x", extra: 1 }])).toEqual({
    ok: true,
    value: [{ option: a, value: "x" }],
  });
});

test("labeled values must be a list of objects", () => {
  fails("x", "Contact methods must be a list.");
  fails({}, "Contact methods must be a list.");
  fails(["x"], "Contact methods must be a list of rows.");
  fails([null], "Contact methods must be a list of rows.");
  fails([[]], "Contact methods must be a list of rows.");
});

test("every row needs an option from its list", () => {
  fails([{ value: "x" }], "Contact methods needs an option on every row.");
  fails([{ option: "nope", value: "x" }], "Contact methods needs an option on every row.");
});

test("every row needs a non-blank value of at most 500 characters", () => {
  fails([{ option: a }], "Contact methods needs a value on every row.");
  fails([{ option: a, value: "   " }], "Contact methods needs a value on every row.");
  fails([{ option: a, value: 5 }], "Contact methods needs a value on every row.");
  expect(parseFieldValue(methods, [{ option: a, value: "x".repeat(500) }]).ok).toBe(true);
  fails([{ option: a, value: "x".repeat(501) }], "Contact methods can be at most 500 characters.");
});

test("a row id must be a uuid and cannot repeat", () => {
  fails([{ id: "nope", option: a, value: "x" }], "Contact methods has an invalid row id.");
  fails(
    [
      { id: rowId, option: a, value: "x" },
      { id: rowId, option: b, value: "y" },
    ],
    "Contact methods has the same row twice.",
  );
  expect(
    parseFieldValue(methods, [
      { id: rowId, option: a, value: "x" },
      { id: rowId2, option: a, value: "x" },
    ]).ok,
  ).toBe(true);
});

test("the same option and value may appear on different rows", () => {
  expect(parseFieldValue(methods, [{ option: a, value: "x" }, { option: a, value: "x" }]).ok).toBe(true);
});

test("webAddress reads a missing scheme as https and rejects non-web values", () => {
  expect(webAddress("example.com/me")).toBe("https://example.com/me");
  expect(webAddress("http://example.com")).toBe("http://example.com");
  expect(webAddress("@noa")).toBeNull();
  expect(webAddress("mailto:noa@example.com")).toBeNull();
  expect(webAddress("jane@example.com")).toBeNull();
  expect(webAddress("https://user:pass@example.com")).toBeNull();
});
