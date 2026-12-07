import { useState } from "react";
import { storedValue, storeValue } from "../lib/stored";

const storageKey = "calendarHidden";

function readHidden(): ReadonlySet<string> {
  try {
    const parsed: unknown = JSON.parse(storedValue(storageKey) ?? "[]");
    return new Set(Array.isArray(parsed) ? parsed.filter((key) => typeof key === "string") : []);
  } catch {
    return new Set();
  }
}

export function useHiddenGroups(): { hidden: ReadonlySet<string>; toggle: (key: string) => void; showAll: () => void } {
  const [hidden, setHidden] = useState(readHidden);
  const keep = (next: ReadonlySet<string>) => {
    storeValue(storageKey, JSON.stringify([...next]));
    setHidden(next);
  };
  return {
    hidden,
    toggle: (key) => keep(hidden.has(key) ? new Set([...hidden].filter((other) => other !== key)) : new Set([...hidden, key])),
    showAll: () => keep(new Set()),
  };
}
