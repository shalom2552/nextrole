import { copy, isTimeZone, settingDefaults, settingDefinitions, type WeekStart } from "@nextrole/shared";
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

export function weekStartIn(value: unknown): WeekStart {
  if (value === undefined) return settingDefaults.weekStart;
  const found = settingDefinitions.weekStart.options.find((option) => option.value === value);
  if (!found) throw new Refusal(400, copy.server.fields.weekStartError(String(value)));
  return found.value;
}

export function readLimit(limit: string | undefined, fallback: number, max: number): number {
  const count = limit === undefined ? fallback : /^\d+$/.test(limit) ? Number(limit) : 0;
  if (count < 1) throw new Refusal(400, copy.server.search.limitError);
  return Math.min(count, max);
}
