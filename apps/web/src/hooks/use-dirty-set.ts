import { useCallback, useState } from "react";

// Which of a page's forms have unsaved edits, so one guard can cover them all.
export function useDirtySet() {
  const [dirty, setDirty] = useState<ReadonlySet<string>>(new Set());

  const mark = useCallback((key: string, isDirty: boolean) => {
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
