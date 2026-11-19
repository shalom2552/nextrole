import { expect, test } from "vitest";
import { suggestionsFor } from "./suggest";

const used = ["Backend Engineer", "Data Engineer", "Engineering Manager", "Designer", "backend engineer"];

test("suggests used values holding the typed text anywhere, those starting with it first", () => {
  expect(suggestionsFor(used, "eng")).toEqual(["Engineering Manager", "backend engineer", "Backend Engineer", "Data Engineer"]);
});

test("suggests nothing for empty text, and not the very text typed, though another spelling of it", () => {
  expect(suggestionsFor(used, "  ")).toEqual([]);
  expect(suggestionsFor(used, "Backend Engineer")).toEqual(["backend engineer"]);
});

test("suggests a short list", () => {
  expect(suggestionsFor(Array.from({ length: 10 }, (_, n) => `Role ${n}`), "role")).toHaveLength(6);
});
