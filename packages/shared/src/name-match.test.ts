import { expect, test } from "vitest";
import { nameRank } from "./name-match.js";
import { nameMatchExamples } from "./name-match-fixtures.js";

test("a name that starts with the term ranks before one with a word that starts with it", () => {
  expect(nameRank("rust", "Rust")).toBe(0);
  expect(nameRank("Rustacean", "rust")).toBe(1);
  expect(nameRank("Big Rust", "rust")).toBe(2);
  expect(nameRank("Trust Co", "rust")).toBe(3);
});

test("a word after a space, hyphen, slash or parenthesis counts as a word start", () => {
  expect(nameRank("Pre-rusted", "rust")).toBe(2);
  expect(nameRank("Ops/Rust", "rust")).toBe(2);
  expect(nameRank("Team (Rust)", "rust")).toBe(2);
  expect(nameRank("Big\tRust", "rust")).toBe(2);
});

test("regex characters in the term match only themselves", () => {
  expect(nameRank("Learn C++", "c++")).toBe(2);
  expect(nameRank("Team (Acme)", "(a")).toBe(2);
  expect(nameRank("Big a.c", "a.c")).toBe(2);
  expect(nameRank("Big abc", "a.c")).toBeNull();
  expect(nameRank("Big a\\d", "a\\d")).toBe(2);
  expect(nameRank("Big a1", "a\\d")).toBeNull();
});

test("a name without the term has no rank", () => {
  expect(nameRank("Gone Fishing", "rust")).toBeNull();
  expect(nameRank("Alpha", "(a")).toBeNull();
});

test.each(nameMatchExamples)("$name ranks $rank for $term", ({ name, term, rank }) => {
  expect(nameRank(name, term)).toBe(rank);
});
