import { copy } from "./copy/index.js";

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

// Postgres refuses U+0000 in text and jsonb, and jsonb refuses half of a UTF-16 surrogate pair, so every text input
// drops NUL (a paste from a PDF can carry it) and turns a lone half (an emoji cut in two) into U+FFFD, as UTF-8 does.
export function storableText(text: string): string {
  return text.replaceAll("\u0000", "").replace(/\p{Cs}/gu, "\uFFFD");
}

// Text as stored: storable, no outer spaces.
export function cleanText(text: string): string {
  return storableText(text).trim();
}

export function tooLong(label: string, max: number): string {
  return copy.server.tooLongError(label, max);
}
