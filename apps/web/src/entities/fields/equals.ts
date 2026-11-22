import { hashKey } from "@tanstack/react-query";

export const sameJson = (a: unknown, b: unknown) => hashKey([a ?? null]) === hashKey([b ?? null]);

export function idsOf(value: unknown): string[] {
  if (typeof value === "string") return [value];
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
}

export function sameIds(a: unknown, b: unknown): boolean {
  const left = idsOf(a);
  const right = idsOf(b);
  return left.length === right.length && left.every((id) => right.includes(id));
}
