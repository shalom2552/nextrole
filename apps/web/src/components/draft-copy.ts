import { isRecord } from "@jobtracker/shared";

// A value still being typed, kept in the browser while its page is hidden. A phone may close a hidden page before the
// save made as it hid lands (offline, or a body too big for a keepalive request), and the copy brings the value back
// when its field shows again. `base` is the saved value it was typed over, so a copy whose value changed elsewhere
// since is not saved over that change.
//
// Only a hidden or closed page has one in storage: a page shown again holds the value in its field and drops its copy.
// Storage is shared by every tab, so a page drops only the copy it kept itself, and a field that shows takes whatever
// copy it finds.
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
// A copy nobody came back to (its record never opened again, or its field deleted) is swept after this long.
const keptFor = 30 * 24 * 60 * 60 * 1000;

// Null as well for blocked storage and for an entry that is not a copy.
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
    // Blocked storage holds no copy.
  }
}

// The copy kept for `key`, removed from storage: the field holds the value from here on.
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
    // Storage full or blocked: the save made as the page hid is all there is.
  }
}

// Drops the copy this page kept for `key`, and leaves one another page kept.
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

// Drops every copy whose key starts with `keyPrefix`, whichever page kept it (a deleted record's).
export function dropDraftCopies(keyPrefix: string) {
  for (const key of keptKeys()) if (key.startsWith(keyPrefix)) remove(key);
}

// Run as the app starts.
export function sweepDraftCopies(now = Date.now()) {
  for (const key of keptKeys()) {
    const kept = read(key);
    if (!kept || now - kept.keptAt > keptFor) remove(key);
  }
}
