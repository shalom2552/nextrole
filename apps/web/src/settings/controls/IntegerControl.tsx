import { type IntegerSetting, plural } from "@nextrole/shared";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { LineInput, numberBoxSize } from "../../components/LineInput";
import { nativeInput } from "../../components/native-input";
import { WithUnit } from "../../components/WithUnit";
import type { ControlProps } from "./types";

const wholeNumber = /^-?\d+$/;

const parse = (text: string) => (wholeNumber.test(text) ? Number(text) : Number.NaN);

export function IntegerControl({ id, name, definition, value, invalid, describedBy, onChange }: ControlProps<IntegerSetting>) {
  const [text, setText] = useState<string | null>(null);
  const shown = text !== null && Object.is(parse(text), value) ? text : Number.isNaN(value) ? "" : String(value);

  const box = (
    <LineInput
      id={id}
      name={name}
      className={cn("w-auto shrink-0", numberBoxSize)}
      {...nativeInput.integer}
      value={shown}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onChange={(event) => {
        setText(event.target.value);
        onChange(parse(event.target.value));
      }}
    />
  );
  return definition.unit ? <WithUnit unit={plural(value, definition.unit)}>{box}</WithUnit> : box;
}
