import { hashKey } from "@tanstack/react-query";

// Equal as JSON whatever the order of an object's keys: Postgres's jsonb reorders them, so notes read back from the
// api list them otherwise than the editor wrote them. TanStack's query-key hash is JSON with each object's keys sorted.
export const sameJson = (a: unknown, b: unknown) => hashKey([a ?? null]) === hashKey([b ?? null]);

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
