import type { IntegerSetting } from "@jobtracker/shared";
import { useState } from "react";
import { LineInput } from "../../components/LineInput";
import { nativeInput } from "../../components/native-input";
import type { ControlProps } from "./types";

const wholeNumber = /^-?\d+$/;
const plurals = new Intl.PluralRules("en");

export function IntegerControl({ id, name, definition, value, invalid, describedBy, onChange }: ControlProps<IntegerSetting>) {
  // The typed text, kept apart from the number so half-typed text ("-", "12a") is not wiped; only a valid number goes up.
  const [text, setText] = useState<string | null>(null);

  function type(next: string) {
    setText(next);
    if (!wholeNumber.test(next)) return;
    const number = Number(next);
    if (number >= definition.min && number <= definition.max) onChange(number);
  }

  return (
    <div className="flex items-center gap-icon-label">
      <LineInput
        id={id}
        name={name}
        className="field-sizing-content min-w-input-digits-min text-right"
        {...nativeInput.integer}
        value={text ?? (Number.isNaN(value) ? "" : String(value))}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(event) => type(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setText(null);
        }}
        onBlur={() => setText(null)}
      />
      {definition.unit && <span className="text-field-label text-faint">{plurals.select(value) === "one" ? definition.unit.one : definition.unit.other}</span>}
    </div>
  );
}
