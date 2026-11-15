export type ParseResult<T> = { ok: true; value: T } | { ok: false; message: string };

export const ok = <T>(value: T): ParseResult<T> => ({ ok: true, value });
export const fail = (message: string): ParseResult<never> => ({ ok: false, message });

export type FieldErrors = Partial<Record<string, string>>;

// A parse that reports each invalid field by key; `message` joins them for a place with one line to show.
export type FieldsResult<T> = { ok: true; value: T } | { ok: false; message: string; errors: FieldErrors };

export function failFields(errors: Record<string, string>): { ok: false; message: string; errors: FieldErrors } {
  return { ok: false, message: Object.values(errors).join(" "), errors };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function tooLong(label: string, max: number): string {
  return `${label} can be at most ${max} characters.`;
}
