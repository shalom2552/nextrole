import { copy } from "./copy/index.js";

export type ParseResult<T> = { ok: true; value: T } | { ok: false; message: string };

export const ok = <T>(value: T): ParseResult<T> => ({ ok: true, value });
export const fail = (message: string): ParseResult<never> => ({ ok: false, message });

export type FieldErrors = Partial<Record<string, string>>;

export type FieldsResult<T> = { ok: true; value: T } | { ok: false; message: string; errors: FieldErrors };

export function failFields(errors: Record<string, string>): { ok: false; message: string; errors: FieldErrors } {
  return { ok: false, message: Object.values(errors).join(" "), errors };
}

export function own<T>(record: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function storableText(text: string): string {
  return text.replaceAll("\u0000", "").replace(/\p{Cs}/gu, "\uFFFD");
}

export function cleanText(text: string): string {
  return storableText(text).trim();
}

export function tooLong(label: string, max: number): string {
  return copy.server.tooLongError(label, max);
}
