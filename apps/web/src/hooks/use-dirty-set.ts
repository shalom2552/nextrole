import { useCallback, useState } from "react";

export type MarkDirty = (key: string, dirty: boolean) => void;

// Which of a page's forms have unsaved edits, so one guard can cover them all.
export function useDirtySet() {
  const [dirty, setDirty] = useState<ReadonlySet<string>>(new Set());

  const mark = useCallback<MarkDirty>((key, isDirty) => {
    setDirty((current) => {
      if (current.has(key) === isDirty) return current;
      const next = new Set(current);
      if (isDirty) next.add(key);
      else next.delete(key);
      return next;
    });
  }, []);

  return { any: dirty.size > 0, mark };
}
