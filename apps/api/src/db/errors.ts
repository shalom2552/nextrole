export const pgErrors = { uniqueViolation: "23505", foreignKeyViolation: "23503" } as const;

export function pgErrorCode(error: unknown): string | undefined {
  for (let current = error; current instanceof Error; current = current.cause) {
    if ("code" in current && typeof current.code === "string") return current.code;
  }
  return undefined;
}
