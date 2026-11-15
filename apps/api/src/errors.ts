import type { FastifyInstance, FastifyServerOptions } from "fastify";
import { busyErrors, pgErrorCode } from "./db/errors.js";

export const serverError = "Something went wrong. Try again.";
const busy = "The app is busy. Try again in a moment.";

function statusOf(error: unknown): number {
  const status = error instanceof Error && "statusCode" in error ? error.statusCode : undefined;
  return typeof status === "number" && status >= 400 && status < 600 ? status : 500;
}

// A request the route's schema refuses names the field and what it must be: "q must be string".
export const schemaErrorFormatter: NonNullable<FastifyServerOptions["schemaErrorFormatter"]> = (errors) =>
  new Error(errors.map((error) => `${error.instancePath.slice(1).replaceAll("/", ".") || "The request"} ${error.message}.`).join(" "));

// Every error answer is `{ message }`. Fastify's own client errors (bad JSON, a body too large, a wrong content type)
// keep their words. Anything else is a bug or an outage: the log gets the error and the client a plain sentence, since
// a database error's message holds the SQL and its values.
export function answerErrors(app: FastifyInstance) {
  app.setErrorHandler((error, request, reply) => {
    const status = statusOf(error);
    if (status < 500 && error instanceof Error) return reply.code(status).send({ message: error.message });
    request.log.error({ err: error }, "request failed");
    if (busyErrors.has(pgErrorCode(error) ?? "")) return reply.code(503).send({ message: busy });
    return reply.code(500).send({ message: serverError });
  });
  app.setNotFoundHandler((_request, reply) => reply.code(404).send({ message: "Not found." }));
}
