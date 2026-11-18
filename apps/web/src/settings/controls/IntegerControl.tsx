import type { IntegerSetting } from "@nextrole/shared";
import { useState } from "react";
import { LineInput } from "../../components/LineInput";
import { nativeInput } from "../../components/native-input";
import type { ControlProps } from "./types";

const wholeNumber = /^-?\d+$/;
const plurals = new Intl.PluralRules("en");

// Text that is not a whole number goes up as NaN, so the shared check refuses it with the setting's own message.
const parse = (text: string) => (wholeNumber.test(text) ? Number(text) : Number.NaN);

export function IntegerControl({ id, name, definition, value, invalid, describedBy, onChange }: ControlProps<IntegerSetting>) {
  // The text as typed, so "12a" or "1.5" stays on screen beside its error instead of the number it stands for.
  const [text, setText] = useState<string | null>(null);
  // A value from outside (Escape, a refetch) that the text no longer stands for wins over it.
  const shown = text !== null && Object.is(parse(text), value) ? text : Number.isNaN(value) ? "" : String(value);

  return (
    <div className="flex items-center gap-icon-label">
      <LineInput
        id={id}
        name={name}
        className="field-sizing-content min-w-input-digits-min text-right"
        {...nativeInput.integer}
        value={shown}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(event) => {
          setText(event.target.value);
          onChange(parse(event.target.value));
        }}
      />
      {definition.unit && <span className="text-field-label text-faint">{plurals.select(value) === "one" ? definition.unit.one : definition.unit.other}</span>}
    </div>
  );
}
