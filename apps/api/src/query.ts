import type { FastifySchema } from "fastify";

// A route's query parameters, each one string at most: Fastify reads `?q=a&q=b` as a list, which this refuses.
export function queryOf(...names: string[]): FastifySchema {
  return { querystring: { type: "object", properties: Object.fromEntries(names.map((name) => [name, { type: "string" }])) } };
}
