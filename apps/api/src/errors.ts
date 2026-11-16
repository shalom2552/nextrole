import { type FieldErrors, somethingWentWrong } from "@jobtracker/shared";
import type { FastifyInstance } from "fastify";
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

const tooLarge = "This is too long to save. Shorten it and try again.";

// Every error answer is `{ message, errors? }`, worded for the person using the app. Refusals keep their words.
// Fastify's own client errors (bad JSON, a wrong content type, a query its schema refuses) come only from a bug in the
// web, so their technical words go to the log and the client gets a plain sentence; a body over Fastify's limit is a
// huge paste, which the user can fix. Anything else is a bug or an outage: the log gets the error and the client a
// plain sentence, since a database error's message holds the SQL and its values.
export function answerErrors(app: FastifyInstance) {
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof Refusal) {
      return reply.code(error.status).send({ message: error.message, ...(error.errors && { errors: error.errors }) });
    }
    const status = statusOf(error);
    if (status < 500) {
      request.log.info({ err: error }, "request refused");
      return reply.code(status).send({ message: status === 413 ? tooLarge : serverError });
    }
    request.log.error({ err: error }, "request failed");
    if (busyErrors.has(pgErrorCode(error) ?? "")) return reply.code(503).send({ message: busy });
    return reply.code(500).send({ message: serverError });
  });
  app.setNotFoundHandler((_request, reply) => reply.code(404).send({ message: "Not found." }));
}
