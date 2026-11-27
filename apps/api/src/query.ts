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
