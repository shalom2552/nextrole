import { expect, test } from "vitest";
import { steadyOrder } from "./steady-order";

const id = (row: { id: string }) => row.id;
const rows = (...ids: string[]) => ids.map((one) => ({ id: one }));

test("rows already shown keep their places when a new answer sorts them elsewhere, and rows gone drop", () => {
  expect(steadyOrder(["a", "b", "c"], rows("b", "c", "a"), id).map(id)).toEqual(["a", "b", "c"]);
  expect(steadyOrder(["a", "b", "c"], rows("c", "a"), id).map(id)).toEqual(["a", "c"]);
});

test("a new row lands after the row it follows in the new answer, or first when it leads", () => {
  expect(steadyOrder(["a", "b", "c"], rows("b", "c", "a", "d"), id).map(id)).toEqual(["a", "d", "b", "c"]);
  expect(steadyOrder(["a", "b"], rows("x", "a", "b"), id).map(id)).toEqual(["x", "a", "b"]);
  expect(steadyOrder([], rows("x", "y"), id).map(id)).toEqual(["x", "y"]);
});
