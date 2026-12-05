import { bulkLimit } from "@nextrole/shared";
import { act, renderHook } from "@testing-library/react";
import { expect, test } from "vitest";
import { useRowSelection } from "./row-selection";

function render(shown: readonly string[] | undefined, view: string | null = null) {
  return renderHook(({ shown, view }) => useRowSelection(shown, view, String), { initialProps: { shown, view } });
}

test("rows a filter hides drop out of the selection, and do not come back with the filter", () => {
  const { result, rerender } = render(["a", "b", "c"]);
  act(() => result.current.toggle("a"));
  act(() => result.current.toggle("c"));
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
  act(() => result.current.toggle("b"));
  expect(result.current.all).toBe("some");
  act(() => result.current.setAll(true));
  expect(result.current.all).toBe(true);
  act(() => result.current.setAll(false));
  expect(result.current.ids).toEqual([]);
});

test("nothing shown means nothing selected", () => {
  const { result, rerender } = render(["a"]);
  act(() => result.current.toggle("a"));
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

test("a row past the most one action takes stays unpicked, and a picked one still drops", () => {
  const rows = Array.from({ length: bulkLimit + 1 }, (_, index) => `r${index}`);
  const { result } = render(rows);
  act(() => result.current.setAll(true));
  act(() => result.current.toggle(`r${bulkLimit}`));
  expect(result.current.ids).toEqual(rows.slice(0, bulkLimit));

  act(() => result.current.toggle("r0"));
  act(() => result.current.toggle(`r${bulkLimit}`));
  expect(result.current.ids).toEqual(rows.slice(1));
});
