import { isRecord } from "@nextrole/shared";

export interface DraftCopy<T> {
  value: T;
  base: T;
}

interface Kept<T> extends DraftCopy<T> {
  page: string;
  keptAt: number;
}

const prefix = "draft:";
const thisPage = Math.random().toString(36).slice(2);
const keptFor = 30 * 24 * 60 * 60 * 1000;

function read(key: string): Kept<unknown> | null {
  try {
    const raw = localStorage.getItem(prefix + key);
    const kept: unknown = raw === null ? null : JSON.parse(raw);
    const valid = isRecord(kept) && "value" in kept && "base" in kept && typeof kept.page === "string" && typeof kept.keptAt === "number";
    return valid ? (kept as unknown as Kept<unknown>) : null;
  } catch {
    return null;
  }
}

function remove(key: string) {
  try {
    localStorage.removeItem(prefix + key);
  } catch {
  }
}

export function takeDraftCopy<T>(key: string): DraftCopy<T> | null {
  const kept = read(key);
  remove(key);
  return kept && { value: kept.value as T, base: kept.base as T };
}

export function keepDraftCopy<T>(key: string, copy: DraftCopy<T>) {
  const kept: Kept<T> = { ...copy, page: thisPage, keptAt: Date.now() };
  try {
    localStorage.setItem(prefix + key, JSON.stringify(kept));
  } catch {
  }
}

export function releaseDraftCopy(key: string) {
  if (read(key)?.page === thisPage) remove(key);
}

function keptKeys(): string[] {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index) ?? "");
    return keys.filter((key) => key.startsWith(prefix)).map((key) => key.slice(prefix.length));
  } catch {
    return [];
  }
}

export function dropDraftCopies(keyPrefix: string) {
  for (const key of keptKeys()) if (key.startsWith(keyPrefix)) remove(key);
}

export function sweepDraftCopies(now = Date.now()) {
  for (const key of keptKeys()) {
    const kept = read(key);
    if (!kept || now - kept.keptAt > keptFor) remove(key);
  }
}
