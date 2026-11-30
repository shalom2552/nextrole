import { copy, type FieldErrors, type FieldsResult, type ParseResult } from "@nextrole/shared";
import type { FastifyInstance } from "fastify";
import { busyErrors, pgErrorCode, pgErrorConstraint } from "./db/errors.js";

export class Refusal extends Error {
  constructor(
    readonly status: 400 | 403 | 404 | 409,
    message: string,
    readonly errors?: FieldErrors,
  ) {
    super(message);
  }
}

export function accepted<T>(parsed: ParseResult<T> | FieldsResult<T>): T {
  if (parsed.ok) return parsed.value;
  throw new Refusal(400, parsed.message, "errors" in parsed ? parsed.errors : undefined);
}

export type Violations = Readonly<Record<string, string | Refusal>>;

export function violationOf(violations: Violations, error: unknown): Refusal | undefined {
  const constraint = pgErrorConstraint(error);
  if (constraint === undefined || !Object.hasOwn(violations, constraint)) return undefined;
  const meaning = violations[constraint];
  return typeof meaning === "string" ? new Refusal(409, meaning) : meaning;
}

export async function refusingViolations<T>(violations: Violations, write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    throw violationOf(violations, error) ?? error;
  }
}

function statusOf(error: unknown): number {
  const status = error instanceof Error && "statusCode" in error ? error.statusCode : undefined;
  return typeof status === "number" && status >= 400 && status < 600 ? status : 500;
}

export function answerErrors(app: FastifyInstance) {
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof Refusal) {
      return reply.code(error.status).send({ message: error.message, ...(error.errors && { errors: error.errors }) });
    }
    const status = statusOf(error);
    if (status < 500) {
      request.log.info({ err: error }, "request refused");
      return reply.code(status).send({ message: status === 413 ? copy.server.tooLargeError : copy.server.unreadableError });
    }
    request.log.error({ err: error }, "request failed");
    if (busyErrors.has(pgErrorCode(error) ?? "")) return reply.code(503).send({ message: copy.server.busyError });
    return reply.code(500).send({ message: copy.common.unexpectedError });
  });
  app.setNotFoundHandler((_request, reply) => reply.code(404).send({ message: copy.server.notFoundError }));
}
