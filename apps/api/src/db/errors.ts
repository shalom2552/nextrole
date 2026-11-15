import { getTableConfig, type PgColumn, type PgTable } from "drizzle-orm/pg-core";

export const pgErrors = {
  uniqueViolation: "23505",
  foreignKeyViolation: "23503",
  notNullViolation: "23502",
  checkViolation: "23514",
  queryCanceled: "57014",
  lockNotAvailable: "55P03",
  deadlockDetected: "40P01",
  serializationFailure: "40001",
} as const;

// Refusals that say the database was busy, not that the request was wrong: the same request may pass a moment later.
export const busyErrors: ReadonlySet<string> = new Set([
  pgErrors.queryCanceled,
  pgErrors.lockNotAvailable,
  pgErrors.deadlockDetected,
  pgErrors.serializationFailure,
]);

export function pgErrorConstraint(error: unknown): string | undefined {
  for (let current = error; current instanceof Error; current = current.cause) {
    if ("constraint" in current && typeof current.constraint === "string") return current.constraint;
  }
  return undefined;
}

export function pgErrorCode(error: unknown): string | undefined {
  for (let current = error; current instanceof Error; current = current.cause) {
    if ("code" in current && typeof current.code === "string") return current.code;
  }
  return undefined;
}

// The name Postgres reports for the foreign key on `column`, as Drizzle names it.
export function foreignKeyName(table: PgTable, column: PgColumn): string {
  const key = getTableConfig(table).foreignKeys.find((candidate) => candidate.reference().columns.includes(column));
  if (!key) throw new Error(`${column.name} has no foreign key`);
  return key.getName();
}
