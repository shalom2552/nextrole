import { idsOf } from "@nextrole/shared";
import { hashKey } from "@tanstack/react-query";

export const sameJson = (a: unknown, b: unknown) => hashKey([a ?? null]) === hashKey([b ?? null]);

export function sameIds(a: unknown, b: unknown): boolean {
  const left = idsOf(a);
  const right = idsOf(b);
  return left.length === right.length && left.every((id) => right.includes(id));
}
