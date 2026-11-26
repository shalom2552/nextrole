import { Command as CommandPrimitive } from "cmdk";
import type { CSSProperties, KeyboardEvent } from "react";
import { isComposing, LineInput } from "../LineInput";
import { nativeInput } from "../native-input";
import { useSearchBox } from "./PickerMenu";

interface PickerSearchProps {
  value: string;
  onValueChange: (value: string) => void;
  name: string;
  label: string;
  placeholder: string;
}

export const pickerBox = (touch: boolean) => ({ "--line-box": touch ? "var(--spacing-picker-item-phone)" : "var(--spacing-picker-item)" }) as CSSProperties;

export function PickerSearch({ value, onValueChange, name, label, placeholder }: PickerSearchProps) {
  useSearchBox();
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

function pickActive(event: KeyboardEvent<HTMLTextAreaElement>) {
  if (event.key !== "Enter" || isComposing(event)) return;
  event.preventDefault();
  event.currentTarget.closest("[cmdk-root]")?.querySelector<HTMLElement>('[cmdk-item][aria-selected="true"]')?.click();
}
