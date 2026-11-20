import { expect, test } from "vitest";
import { copy } from "../copy/index.js";
import type { FieldDefinition } from "../entity-types.js";
import { parseFieldValue, webAddress } from "./values.js";

test("webAddress reads a missing scheme as https and rejects non-web values", () => {
  expect(webAddress("example.com/me")).toBe("https://example.com/me");
  expect(webAddress("http://example.com")).toBe("http://example.com");
  expect(webAddress("@noa")).toBeNull();
  expect(webAddress("mailto:noa@example.com")).toBeNull();
  expect(webAddress("jane@example.com")).toBeNull();
  expect(webAddress("https://user:pass@example.com")).toBeNull();
});

const age: FieldDefinition = { key: "age", label: "Age", kind: "number", min: 0, max: 120 };

test("a number inside its range, ends included, is kept", () => {
  expect(parseFieldValue(age, 0)).toEqual({ ok: true, value: 0 });
  expect(parseFieldValue(age, 120)).toEqual({ ok: true, value: 120 });
  expect(parseFieldValue(age, 33.5)).toEqual({ ok: true, value: 33.5 });
});

test("a number outside its range fails", () => {
  expect(parseFieldValue(age, -1)).toEqual({ ok: false, message: copy.fields.value.between("Age", 0, 120) });
  expect(parseFieldValue(age, 121)).toEqual({ ok: false, message: copy.fields.value.between("Age", 0, 120) });
});

test("a range with one end checks only that end", () => {
  const atLeast: FieldDefinition = { key: "score", label: "Score", kind: "number", min: 1 };
  const atMost: FieldDefinition = { key: "score", label: "Score", kind: "number", max: 5 };
  expect(parseFieldValue(atLeast, 0)).toEqual({ ok: false, message: copy.fields.value.atLeast("Score", 1) });
  expect(parseFieldValue(atLeast, 1000)).toEqual({ ok: true, value: 1000 });
  expect(parseFieldValue(atMost, 6)).toEqual({ ok: false, message: copy.fields.value.atMost("Score", 5) });
  expect(parseFieldValue(atMost, -1000)).toEqual({ ok: true, value: -1000 });
});

test("an empty number stays empty whatever its range", () => {
  expect(parseFieldValue(age, null)).toEqual({ ok: true, value: null });
});

test("a lone surrogate half in a text value is stored as U+FFFD", () => {
  const name: FieldDefinition = { key: "name", label: "Name", kind: "text" };

  expect(parseFieldValue(name, `Dana ${String.fromCharCode(0xd83d)}`)).toEqual({ ok: true, value: "Dana \uFFFD" });
});

test("a NUL in a text value is dropped, and a value of only NUL is empty", () => {
  const name: FieldDefinition = { key: "name", label: "Name", kind: "text" };

  expect(parseFieldValue(name, `Da${String.fromCharCode(0)}na`)).toEqual({ ok: true, value: "Dana" });
  expect(parseFieldValue(name, String.fromCharCode(0))).toEqual({ ok: true, value: null });
});
