import { type ComponentProps, useState } from "react";
import { LineInput } from "./LineInput";

interface NumberBoxProps<Value extends number | null> extends Omit<ComponentProps<typeof LineInput>, "value" | "onChange"> {
  value: Value;
  parse: (text: string) => Value;
  onChange: (value: Value) => void;
  display?: (value: number) => string;
}

export const parseNumber = (text: string): number | null => (text.trim() === "" ? null : Number(text));

export function NumberBox<Value extends number | null>({ value, parse, onChange, display, onFocus, onBlur, ...props }: NumberBoxProps<Value>) {
  const [text, setText] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const typed = text !== null && Object.is(parse(text), value) ? text : null;
  const shown = value === null || Number.isNaN(value) ? (typed ?? "") : display && !focused ? display(value) : (typed ?? String(value));
  return (
    <LineInput
      {...props}
      value={shown}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      onChange={(event) => {
        setText(event.target.value);
        onChange(parse(event.target.value));
      }}
    />
  );
}
