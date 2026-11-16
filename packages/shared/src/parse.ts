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

// Postgres refuses U+0000 in text and jsonb, and a paste from a PDF can carry it, so every text input drops it.
export function withoutNul(text: string): string {
  return text.replaceAll("\u0000", "");
}

// Text as stored: no NUL, no outer spaces.
export function cleanText(text: string): string {
  return withoutNul(text).trim();
}

export function tooLong(label: string, max: number): string {
  return `${label} can be at most ${max.toLocaleString("en-US")} characters.`;
}
