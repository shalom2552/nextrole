import { useState } from "react";

export function useLast<T>(value: T): T {
  const [held, setHeld] = useState(value);
  if (value != null && value !== held) setHeld(value);
  return value ?? held;
}
