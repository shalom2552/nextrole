import { type FieldErrors, somethingWentWrong } from "@jobtracker/shared";
import type { FastifyInstance, FastifyServerOptions } from "fastify";
import { busyErrors, pgErrorCode, pgErrorConstraint } from "./db/errors.js";

export const serverError = somethingWentWrong;
const busy = "The app is busy. Try again in a moment.";

// A request that cannot be done as asked: the store or route that knows why throws one, and the error handler answers
// it as `{ message, errors? }` with its status.
export class Refusal extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409,
    message: string,
    readonly errors?: FieldErrors,
  ) {
    super(message);
  }
}

// What a Postgres constraint refusal means to this write, by the constraint's name: a message (409) or a Refusal. Any
// other violation stays a server error, so a constraint added later never answers with a message meant for another.
type Violations = Readonly<Record<string, string | Refusal>>;

export async function refusingViolations<T>(violations: Violations, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    const constraint = pgErrorConstraint(error);
    if (constraint === undefined || !Object.hasOwn(violations, constraint)) throw error;
    const meaning = violations[constraint];
    throw typeof meaning === "string" ? new Refusal(409, meaning) : meaning;
  }
}

function statusOf(error: unknown): number {
  const status = error instanceof Error && "statusCode" in error ? error.statusCode : undefined;
  return typeof status === "number" && status >= 400 && status < 600 ? status : 500;
}

// A request the route's schema refuses names the field and what it must be: "q must be string".
export const schemaErrorFormatter: NonNullable<FastifyServerOptions["schemaErrorFormatter"]> = (errors) =>
  new Error(errors.map((error) => `${error.instancePath.slice(1).replaceAll("/", ".") || "The request"} ${error.message}.`).join(" "));

// Every error answer is `{ message, errors? }`. Refusals and Fastify's own client errors (bad JSON, a body too large, a
// wrong content type) keep their words. Anything else is a bug or an outage: the log gets the error and the client a
// plain sentence, since a database error's message holds the SQL and its values.
export function answerErrors(app: FastifyInstance) {
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof Refusal) {
      return reply.code(error.status).send({ message: error.message, ...(error.errors && { errors: error.errors }) });
    }
    const status = statusOf(error);
    if (status < 500 && error instanceof Error) return reply.code(status).send({ message: error.message });
    request.log.error({ err: error }, "request failed");
    if (busyErrors.has(pgErrorCode(error) ?? "")) return reply.code(503).send({ message: busy });
    return reply.code(500).send({ message: serverError });
  });
  app.setNotFoundHandler((_request, reply) => reply.code(404).send({ message: "Not found." }));
}
