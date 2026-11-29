import { expect, test } from "vitest";
import { optionLists } from "./option-lists.js";
import { server } from "./server.js";
import { terms } from "./terms.js";

const { moveBody, noReplacementBody } = optionLists.deleteOption;
const { inUseError } = server.optionLists;
const history = terms.stageHistory.sentence;

test("a delete counts only the records that hold the option, and says the stage history that names it moves too", () => {
  const both = moveBody({ records: 83, links: 0, history: 316 });
  expect([both.includes("83 records"), both.includes("316"), both.includes("399"), both.toLowerCase().includes(history)]).toEqual([true, false, false, true]);

  const held = moveBody({ records: 1, links: 0, history: 0 });
  expect([held.includes("1 record"), held.toLowerCase().includes(history)]).toEqual([true, false]);
});

test.each([
  ["a delete's body", moveBody({ records: 0, links: 0, history: 2 })],
  ["a delete with nowhere to go", noReplacementBody({ records: 0, links: 0, history: 1 }, terms.stage)],
  ["the api's refusal", inUseError("Offer", { records: 0, links: 0, history: 2 })],
])("when only stage history names an option, %s says so and never says records use it", (_name, text) => {
  expect([text.toLowerCase().includes(history), /\buses?\b|used by/.test(text)]).toEqual([true, false]);
});

test("the api's refusal counts the records that hold the option, as the delete does, and never the history", () => {
  const refusal = inUseError("Offer", { records: 83, links: 0, history: 316 });
  expect([refusal.includes("83 records"), refusal.includes("316"), refusal.includes("399")]).toEqual([true, false, false]);

  const held = inUseError("Offer", { records: 1, links: 0, history: 0 });
  expect([held.includes("1 record"), held.includes(history)]).toEqual([true, false]);
});

test("a delete names the Profile as one holder, apart from records, in the body, the Clear choice and the api's refusal", () => {
  const { clear } = optionLists.deleteOption;
  const alone = { records: 0, links: 0, history: 0, profile: true };
  const withRecords = { records: 3, links: 0, history: 0, profile: true };

  expect([moveBody(alone).startsWith("Your Profile uses it."), moveBody(alone).includes("record")]).toEqual([true, false]);
  expect(moveBody(withRecords).startsWith("3 records and your Profile use it.")).toBe(true);
  expect([clear(alone), clear(withRecords), clear({ records: 3, links: 6, profile: true })]).toEqual(["Clear from Profile", "Clear from All", "Clear from All"]);
  expect(clear({ records: 3, links: 0 })).toBe("Clear from 3 Records");
  expect([inUseError("Berlin", alone).startsWith("Your Profile uses “Berlin”."), inUseError("Berlin", alone).includes("record")]).toEqual([true, false]);
});

test("a delete held by several kinds of holder says they go, and the refusal's verb agrees with one holder", () => {
  expect(moveBody({ records: 2, links: 1, history: 0 }).endsWith("Choose where they go.")).toBe(true);
  expect(inUseError("Offer", { records: 1, links: 0, history: 0 }).startsWith("1 record uses ")).toBe(true);
});
