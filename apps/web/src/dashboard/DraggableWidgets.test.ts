import { expect, test } from "vitest";
import { testId } from "../option-lists/fake-api";
import { dropMove } from "./DraggableWidgets";

const ids = [testId(1), testId(2), testId(3), testId(4)];

test("a drop on a later Widget takes its place and shows after it", () => {
  expect(dropMove(ids, testId(1), testId(3))).toEqual({ edit: { move: { id: testId(1), to: testId(3) } }, side: "after" });
});

test("a drop on an earlier Widget takes its place and shows before it", () => {
  expect(dropMove(ids, testId(4), testId(2))).toEqual({ edit: { move: { id: testId(4), to: testId(2) } }, side: "before" });
});

test("a drop on itself, outside every Widget or on one no longer shown moves nothing", () => {
  expect(dropMove(ids, testId(2), testId(2))).toBeNull();
  expect(dropMove(ids, testId(2), null)).toBeNull();
  expect(dropMove(ids, testId(2), undefined)).toBeNull();
  expect(dropMove(ids, testId(2), testId(9))).toBeNull();
  expect(dropMove(ids, testId(9), testId(2))).toBeNull();
});
