import { expect, test } from "vitest";
import { focusedRow, keepFocus, type ListRow, nextRows } from "./row-motion";

const key = (item: string) => item;
const rows = (...keys: string[]): ListRow<string>[] => keys.map((one) => ({ key: one.replace("~", ""), item: one.replace("~", ""), leaving: one.startsWith("~") }));
const drawn = (next: ListRow<string>[]) => next.map((row) => (row.leaving ? `~${row.key}` : row.key));

test("a row that left stays where it was, leaving, and the next cached row enters at the end", () => {
  const { rows: next, moves } = nextRows(rows("a", "b", "c"), ["a", "c", "d"], key);

  expect(drawn(next)).toEqual(["a", "~b", "c", "d"]);
  expect(moves).toEqual({ entering: ["d"], leaving: ["b"] });
});

test("the first and the last row leave in place", () => {
  expect(drawn(nextRows(rows("a", "b"), ["b"], key).rows)).toEqual(["~a", "b"]);
  expect(drawn(nextRows(rows("a", "b"), ["a"], key).rows)).toEqual(["a", "~b"]);
  expect(drawn(nextRows(rows("a"), [], key).rows)).toEqual(["~a"]);
});

test("a row still leaving keeps its place and is not sent to leave again", () => {
  const { rows: next, moves } = nextRows(rows("a", "~b", "c"), ["a"], key);

  expect(drawn(next)).toEqual(["a", "~b", "~c"]);
  expect(moves).toEqual({ entering: [], leaving: ["c"] });
});

test("a row that comes back while leaving enters again, and a row put back in the middle enters there", () => {
  expect(nextRows(rows("a", "~b", "c"), ["a", "b", "c"], key)).toEqual({ rows: rows("a", "b", "c"), moves: { entering: ["b"], leaving: [] } });
  expect(nextRows(rows("a", "c"), ["a", "b", "c"], key).moves).toEqual({ entering: ["b"], leaving: [] });
});

test("the same rows move nothing", () => {
  expect(nextRows(rows("a", "b"), ["a", "b"], key).moves).toEqual({ entering: [], leaving: [] });
});

function drawList(keys: string[]) {
  const list = document.createElement("ul");
  for (const one of keys) {
    const row = document.createElement("li");
    row.innerHTML = `<a href="#${one}">${one}</a><button data-row-action="push">${one}</button>`;
    list.append(row);
  }
  document.body.append(list);
  return list;
}

test("a row that moves to a new place gets its focus back where a browser dropped it on the move, and nothing else is pulled", () => {
  const list = drawList(["a", "b", "c"]);
  list.querySelector("button")?.focus();
  const held = focusedRow(list, rows("a", "b", "c"));
  expect(held).toEqual({ key: "a", action: "push" });

  list.append(list.children[0] as Element);
  (document.activeElement as HTMLElement).blur();
  keepFocus(list, rows("b", "c", "a"), held as NonNullable<typeof held>);
  expect(document.activeElement).toBe(list.children[2]?.querySelector("button"));

  const elsewhere = document.createElement("button");
  document.body.append(elsewhere);
  elsewhere.focus();
  keepFocus(list, rows("b", "c", "a"), { key: "b", action: undefined });
  expect(document.activeElement).toBe(elsewhere);
  list.remove();
  elsewhere.remove();
});
