import { useState } from "react";

export function steadyOrder<Row extends object>(before: readonly string[], rows: readonly Row[], keyOf: (row: Row) => string): Row[] {
  const byKey = new Map(rows.map((row) => [keyOf(row), row]));
  const placed = before.flatMap((key) => byKey.get(key) ?? []);
  const known = new Set(placed.map(keyOf));
  for (const [at, row] of rows.entries()) {
    if (known.has(keyOf(row))) continue;
    const after = rows.slice(0, at).findLast((earlier) => placed.includes(earlier));
    placed.splice(after === undefined ? 0 : placed.indexOf(after) + 1, 0, row);
    known.add(keyOf(row));
  }
  return placed;
}

export function useSteadyOrder<Row extends object>(rows: readonly Row[], keyOf: (row: Row) => string): readonly Row[] {
  const [seen, setSeen] = useState<{ rows: readonly Row[]; placed: readonly Row[] }>(() => ({ rows, placed: rows }));
  if (seen.rows.length === rows.length && seen.rows.every((row, at) => row === rows[at])) return seen.placed;
  const placed = steadyOrder(seen.placed.map(keyOf), rows, keyOf);
  setSeen({ rows, placed });
  return placed;
}
