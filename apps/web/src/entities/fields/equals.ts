export const sameJson = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// The ids a value holds, whether it keeps one (a string) or several (an array).
export function idsOf(value: unknown): string[] {
  if (typeof value === "string") return [value];
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
}

// Chosen options and records are a set; the order they were picked in is no edit.
export function sameIds(a: unknown, b: unknown): boolean {
  const left = idsOf(a);
  const right = idsOf(b);
  return left.length === right.length && left.every((id) => right.includes(id));
}
