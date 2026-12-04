import { describe, expect, test } from "vitest";
import { equalGrid, tileGrid, tileRows, tilesAcross } from "./tile-rows";

const tile = 128;
const gap = 1;
const widths = [0, 208, 296, 380, 640, 707, 740, 1100, 1600];
const counts = Array.from({ length: 12 }, (_, i) => i + 1);

test("as many tiles go across as fit at their least width, at least one", () => {
  expect(tilesAcross(640, tile, gap)).toBe(4);
  expect(tilesAcross(707, tile, gap)).toBe(5);
  expect(tilesAcross(296, tile, gap)).toBe(2);
  expect(tilesAcross(208, tile, gap)).toBe(1);
  expect(tilesAcross(0, tile, gap)).toBe(1);
  expect(tilesAcross(640, Number.NaN, gap)).toBe(1);
});

test("six Stages come out six, three or two across, never four then two or five then one", () => {
  expect(tileRows(6, 8)).toEqual([6]);
  expect(tileRows(6, 6)).toEqual([6]);
  expect(tileRows(6, 5)).toEqual([3, 3]);
  expect(tileRows(6, 4)).toEqual([3, 3]);
  expect(tileRows(6, 3)).toEqual([3, 3]);
  expect(tileRows(6, 2)).toEqual([2, 2, 2]);
  expect(tileRows(6, 1)).toEqual([1, 1, 1, 1, 1, 1]);
});

test("counts that do not divide split into rows one tile apart, the longer rows first", () => {
  expect(tileRows(5, 4)).toEqual([3, 2]);
  expect(tileRows(7, 4)).toEqual([4, 3]);
  expect(tileRows(11, 4)).toEqual([4, 4, 3]);
  expect(tileRows(11, 6)).toEqual([6, 5]);
  expect(tileRows(0, 4)).toEqual([]);
});

test("equal tiles keep one width, so a short last row leaves room instead of stretching", () => {
  expect(equalGrid(5, 6)).toEqual({ columns: 5, spans: [1, 1, 1, 1, 1] });
  expect(equalGrid(5, 4)).toEqual({ columns: 3, spans: [1, 1, 1, 1, 1] });
  expect(equalGrid(5, 2)).toEqual({ columns: 2, spans: [1, 1, 1, 1, 1] });
  expect(equalGrid(0, 3).spans).toEqual([]);
});

describe.each(widths)("at %ipx", (width) => {
  const across = tilesAcross(width, tile, gap);
  test.each(counts)("%i Stages fill every row, with the fewest rows and no lone tile beside empty room", (count) => {
    const rows = tileRows(count, across);
    expect(rows.reduce((all, size) => all + size, 0)).toBe(count);
    expect(rows).toHaveLength(Math.ceil(count / across));
    expect(Math.max(...rows)).toBeLessThanOrEqual(across);
    expect(Math.max(...rows) - Math.min(...rows)).toBeLessThanOrEqual(1);
    if (rows.length > 1 && rows.includes(1)) expect(across).toBeLessThanOrEqual(2);

    const { columns, spans } = tileGrid(count, across);
    expect(spans).toHaveLength(count);
    let at = 0;
    for (const size of rows) {
      const row = spans.slice(at, at + size);
      expect(row.every((span) => Number.isInteger(span) && span === row[0])).toBe(true);
      expect(row.reduce((all, span) => all + span, 0)).toBe(columns);
      at += size;
    }
  });
});
