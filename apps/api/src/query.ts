import { copy, isTimeZone } from "@nextrole/shared";
import type { FastifySchema } from "fastify";
import { Refusal } from "./errors.js";

export function queryOf(...names: string[]): FastifySchema {
  return { querystring: { type: "object", properties: Object.fromEntries(names.map((name) => [name, { type: "string" }])) } };
}

export function timeZoneOf(value: unknown): string {
  if (value === undefined) throw new Refusal(400, copy.server.noTimeZoneError);
  if (!isTimeZone(value)) throw new Refusal(400, copy.server.fields.timeZoneError(String(value)));
  return value;
}

export function readLimit(limit: string | undefined, fallback: number, max: number): number {
  const count = limit === undefined ? fallback : /^\d+$/.test(limit) ? Number(limit) : 0;
  if (count < 1) throw new Refusal(400, copy.server.search.limitError);
  return Math.min(count, max);
}
