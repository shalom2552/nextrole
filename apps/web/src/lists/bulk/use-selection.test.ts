import { bulkLimit } from "@nextrole/shared";
import { act, renderHook } from "@testing-library/react";
import { expect, test } from "vitest";
import { useSelection } from "./use-selection";

function render(shown: readonly string[] | undefined, view: string | null = null) {
  return renderHook(({ shown, view }) => useSelection(shown, view), { initialProps: { shown, view } });
}

test("rows a filter hides drop out of the selection, and do not come back with the filter", () => {
  const { result, rerender } = render(["a", "b", "c"]);
  act(() => result.current.toggle("a", { range: false }));
  act(() => result.current.toggle("c", { range: false }));
  expect(result.current.ids).toEqual(["a", "c"]);

  rerender({ shown: ["a", "b"], view: null });
  expect(result.current.ids).toEqual(["a"]);
  rerender({ shown: ["a", "b", "c"], view: null });
  expect(result.current.ids).toEqual(["a"]);
  expect(result.current.has("c")).toBe(false);
});

test("a view switch clears the selection; sorting the same rows keeps it", () => {
  const { result, rerender } = render(["a", "b"], "v1");
  act(() => result.current.setAll(true));
  rerender({ shown: ["b", "a"], view: "v1" });
  expect(result.current.ids).toEqual(["b", "a"]);

  rerender({ shown: ["b", "a"], view: "v2" });
  expect(result.current.ids).toEqual([]);
});

test("Select all reads as mixed while some rows are picked, and picks or drops every shown row", () => {
  const { result } = render(["a", "b", "c"]);
  expect(result.current.all).toBe(false);
  act(() => result.current.toggle("b", { range: false }));
  expect(result.current.all).toBe("some");
  act(() => result.current.setAll(true));
  expect(result.current.all).toBe(true);
  act(() => result.current.setAll(false));
  expect(result.current.ids).toEqual([]);
});

test("a range pick sets every row from the last one pressed to this one, as this one turns", () => {
  const { result } = render(["a", "b", "c", "d", "e"]);
  act(() => result.current.toggle("b", { range: false }));
  act(() => result.current.toggle("d", { range: true }));
  expect(result.current.ids).toEqual(["b", "c", "d"]);
  act(() => result.current.toggle("c", { range: true }));
  expect(result.current.ids).toEqual(["b"]);
  act(() => result.current.toggle("a", { range: true }));
  expect(result.current.ids).toEqual(["a", "b", "c"]);
});

test("nothing shown means nothing selected", () => {
  const { result, rerender } = render(["a"]);
  act(() => result.current.toggle("a", { range: false }));
  rerender({ shown: undefined, view: null });
  expect(result.current.ids).toEqual([]);
});

test("Select all on a list longer than one action takes picks the first rows up to that many, and reads as checked", () => {
  const rows = Array.from({ length: bulkLimit + 3 }, (_, index) => `r${index}`);
  const { result } = render(rows);
  act(() => result.current.setAll(true));
  expect(result.current.ids).toEqual(rows.slice(0, bulkLimit));
  expect(result.current.all).toBe(true);
});
