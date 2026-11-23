import { expect, test } from "vitest";
import { optionLists } from "./option-lists.js";

const { moveBody, noReplacementBody } = optionLists.deleteOption;

test("a delete counts only the records that hold the option, and says the stage history that names it moves too", () => {
  expect(moveBody({ records: 83, links: 0, history: 316 })).toBe("83 records use it. Choose where those records go. Stage history that names it moves there too.");
  expect(moveBody({ records: 1, links: 0, history: 0 })).toBe("1 record uses it. Choose where that record goes.");
  expect(moveBody({ records: 0, links: 0, history: 2 })).toBe("The stage history of 2 records names it. Choose where it goes.");
  expect(noReplacementBody({ records: 0, links: 0, history: 1 }, { title: { one: "Stage", many: "Stages" }, sentence: { one: "stage", many: "stages" } })).toBe(
    "The stage history of 1 record names it. Add and save another stage first, so it has somewhere to go.",
  );
});
