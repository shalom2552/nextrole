import { Command as CommandPrimitive } from "cmdk";
import type { CSSProperties, KeyboardEvent } from "react";
import { cn } from "@/lib/utils";
import { isComposing, LineInput } from "../LineInput";
import { nativeInput } from "../native-input";

interface PickerSearchProps {
  value: string;
  onValueChange: (value: string) => void;
  name: string;
  label: string;
  placeholder: string;
  touch: boolean;
}

// A text box in a picker is as tall as its rows.
export const pickerBox = (touch: boolean) => ({ "--line-box": touch ? "var(--spacing-picker-item-phone)" : "var(--spacing-picker)" }) as CSSProperties;

export function PickerSearch({ value, onValueChange, name, label, placeholder, touch }: PickerSearchProps) {
  return (
    <CommandPrimitive.Input asChild value={value} onValueChange={onValueChange}>
      <LineInput
        {...nativeInput.search}
        name={name}
        aria-label={label}
        placeholder={placeholder}
        onKeyDown={pickActive}
        style={pickerBox(touch)}
        className={cn("shrink-0 md:text-body", touch ? "m-menu-pad w-auto" : "mb-menu-pad")}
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
