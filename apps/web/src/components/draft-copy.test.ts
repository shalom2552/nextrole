import { afterEach, expect, test } from "vitest";
import { keepDraftCopy, sweepDraftCopies, takeDraftCopy } from "./draft-copy";

const day = 24 * 60 * 60 * 1000;

afterEach(() => localStorage.clear());

test("the sweep at start drops copies kept a month ago and entries that are not copies, and keeps the rest", () => {
  keepDraftCopy("organizations/1/name", { value: "Acme Labs", base: "Acme" });
  localStorage.setItem("draft:organizations/2/name", "not a copy");
  localStorage.setItem("accent", "white");

  sweepDraftCopies(Date.now() + 29 * day);
  expect(localStorage.length).toBe(2);
  sweepDraftCopies(Date.now() + 31 * day);

  expect(takeDraftCopy("organizations/1/name")).toBeNull();
  expect(localStorage.getItem("accent")).toBe("white");
  expect(localStorage.length).toBe(1);
});
