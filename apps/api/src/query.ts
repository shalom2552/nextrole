import type { FastifySchema } from "fastify";

export function queryOf(...names: string[]): FastifySchema {
  return { querystring: { type: "object", properties: Object.fromEntries(names.map((name) => [name, { type: "string" }])) } };
}
