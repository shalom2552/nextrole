import { useState } from "react";

export function useSameItems<T>(items: readonly T[]): readonly T[] {
  const [held, setHeld] = useState(items);
  if (held.length === items.length && held.every((item, index) => item === items[index])) return held;
  setHeld(items);
  return items;
}
