import { type ChangeEvent, type KeyboardEvent, useId, useState } from "react";
import { isComposing } from "./LineInput";

export function useAddLine(add: (typed: string) => Promise<string | null>) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();

  async function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (isComposing(event)) return;
    if (event.key === "Escape") {
      setValue("");
      setError(null);
      return;
    }
    if (event.key !== "Enter" || !value.trim()) return;
    event.preventDefault();
    const typed = value;
    setValue("");
    setError(null);
    const failure = await add(typed);
    if (!failure) return;
    setValue((current) => current || typed);
    setError(failure);
  }

  return {
    error,
    errorId,
    input: {
      value,
      enterKeyHint: "enter",
      "aria-invalid": error ? true : undefined,
      "aria-describedby": error ? errorId : undefined,
      onChange: (event: ChangeEvent<HTMLTextAreaElement>) => {
        setValue(event.target.value);
        setError(null);
      },
      onKeyDown,
    },
  } as const;
}
