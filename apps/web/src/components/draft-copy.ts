import { isRecord } from "@jobtracker/shared";

// A value still being typed, kept in the browser while the page is hidden. A phone may close a hidden page before the
// save made as it hid lands (offline, or a body too big for a keepalive request), and the copy brings the value back
// when its field shows again. `base` is the saved value it was typed over, so a copy whose value changed elsewhere
// since is not saved over that change.
export interface DraftCopy<T> {
  value: T;
  base: T;
}

const prefix = "draft:";

export function readDraftCopy<T>(key: string): DraftCopy<T> | null {
  try {
    const raw = localStorage.getItem(prefix + key);
    const copy: unknown = raw === null ? null : JSON.parse(raw);
    return isRecord(copy) && "value" in copy && "base" in copy ? (copy as unknown as DraftCopy<T>) : null;
  } catch {
    return null;
  }
}

export function keepDraftCopy<T>(key: string, copy: DraftCopy<T>) {
  try {
    localStorage.setItem(prefix + key, JSON.stringify(copy));
  } catch {
    // Storage full or blocked: the save made as the page hid is all there is.
  }
}

export function dropDraftCopy(key: string) {
  try {
    localStorage.removeItem(prefix + key);
  } catch {
    // Blocked storage holds no copy to drop.
  }
}
