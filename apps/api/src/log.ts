import { DrizzleQueryError } from "drizzle-orm";
import { pgErrorCode, pgErrorConstraint } from "./db/errors.js";

type LoggedError = {
  type: string;
  message: string;
  stack: string;
  code?: string;
  constraint?: string;
  statusCode?: unknown;
  cause?: LoggedError;
};

export function loggedError(error: Error): LoggedError {
  const message = error instanceof DrizzleQueryError ? error.query : error.message;
  const code = pgErrorCode(error);
  const constraint = pgErrorConstraint(error);
  return {
    type: error.name,
    message,
    stack: (error.stack ?? "").replace(error.message, () => message),
    ...(code !== undefined && { code }),
    ...(constraint !== undefined && { constraint }),
    ...("statusCode" in error && { statusCode: error.statusCode }),
    ...(error.cause instanceof Error && { cause: loggedError(error.cause) }),
  };
}
