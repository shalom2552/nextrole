import { type IntegerSetting, plural } from "@nextrole/shared";
import { cn } from "@/lib/utils";
import { numberBoxSize } from "../../components/LineInput";
import { nativeInput } from "../../components/native-input";
import { NumberBox } from "../../components/NumberBox";
import { WithUnit } from "../../components/WithUnit";
import type { ControlProps } from "./types";

const wholeNumber = /^-?\d+$/;

const parse = (text: string) => (wholeNumber.test(text) ? Number(text) : Number.NaN);

export function IntegerControl({ id, name, label, definition, value, invalid, describedBy, onChange }: ControlProps<IntegerSetting>) {
  const box = (
    <NumberBox
      id={id}
      name={name}
      aria-label={label}
      className={cn("w-auto shrink-0", numberBoxSize)}
      {...nativeInput.integer}
      value={value}
      parse={parse}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onChange={onChange}
    />
  );
  return definition.unit ? <WithUnit unit={plural(value, definition.unit)}>{box}</WithUnit> : box;
}
