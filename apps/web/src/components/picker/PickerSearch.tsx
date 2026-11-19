import { Command as CommandPrimitive } from "cmdk";
import type { CSSProperties, KeyboardEvent } from "react";
import { isComposing, LineInput } from "../LineInput";
import { nativeInput } from "../native-input";

interface PickerSearchProps {
  value: string;
  onValueChange: (value: string) => void;
  name: string;
  label: string;
  placeholder: string;
}

// A text box in a picker is as tall as its rows.
export const pickerBox = (touch: boolean) => ({ "--line-box": touch ? "var(--spacing-picker-item-phone)" : "var(--spacing-picker-item)" }) as CSSProperties;

// The menu's top row, not a box (`data-picker-search` in `index.css`).
export function PickerSearch({ value, onValueChange, name, label, placeholder }: PickerSearchProps) {
  return (
    <CommandPrimitive.Input asChild value={value} onValueChange={onValueChange}>
      <LineInput
        {...nativeInput.search}
        name={name}
        aria-label={label}
        placeholder={placeholder}
        onKeyDown={pickActive}
        data-picker-search=""
        className="shrink-0 md:text-body"
      />
    </CommandPrimitive.Input>
  );
}

// LineInput always prevents Enter and cmdk skips prevented keys, so cmdk never sees it. Preventing it here also keeps
// LineInput from submitting a form around the picker.
function pickActive(event: KeyboardEvent<HTMLTextAreaElement>) {
  if (event.key !== "Enter" || isComposing(event)) return;
  event.preventDefault();
  event.currentTarget.closest("[cmdk-root]")?.querySelector<HTMLElement>('[cmdk-item][aria-selected="true"]')?.click();
}
