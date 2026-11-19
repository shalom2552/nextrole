import type { EntityType, FieldDefinition } from "@nextrole/shared";
import { type KeyboardEvent, type ReactNode, type RefObject, useId, useMemo, useRef, useState } from "react";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { isComposing } from "../../components/LineInput";
import { PickerItemName, pickerRow } from "../../components/picker/PickerMenu";
import { pageGutter } from "../../components/picker/PickerSurface";
import { useBelow } from "../../hooks/use-below";
import { useEntityList } from "../api";

const suggestionMax = 6;

// The values a field holds on other records, one per spelling, from the type's list the app keeps cached.
function useUsedValues(type: EntityType, field: FieldDefinition, recordId: string | undefined): string[] {
  const list = useEntityList(type);
  return useMemo(() => {
    const used = new Set<string>();
    for (const record of list.data ?? []) {
      const value = record.values[field.key];
      if (record.id !== recordId && typeof value === "string" && value.trim() !== "") used.add(value);
    }
    return [...used];
  }, [list.data, field.key, recordId]);
}

// Used values holding the typed text anywhere, those starting with it first; none for the very text typed.
export function suggestionsFor(used: readonly string[], typed: string): string[] {
  const term = typed.trim().toLowerCase();
  if (term === "") return [];
  const starts = (value: string) => (value.toLowerCase().startsWith(term) ? 0 : 1);
  return used
    .filter((value) => value !== typed.trim() && value.toLowerCase().includes(term))
    .sort((a, b) => starts(a) - starts(b) || a.localeCompare(b))
    .slice(0, suggestionMax);
}

export interface Combobox {
  ref: RefObject<HTMLTextAreaElement | null>;
  role: "combobox";
  "aria-autocomplete": "list";
  "aria-expanded": boolean;
  "aria-controls": string;
  "aria-activedescendant": string | undefined;
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  onInput: () => void;
  onBlur: () => void;
}

interface SuggestedInputProps {
  type: EntityType;
  field: FieldDefinition;
  recordId: string | undefined;
  value: string;
  onChange: (value: string) => void;
  // A pressed suggestion is a choice made, so it saves at once, as a picked option does.
  onCommit?: (value: string) => void;
  // The text box, given what makes it a combobox over the list.
  children: (combobox: Combobox) => ReactNode;
}

// A text box that, while typed in, offers values other records already hold under it, so one spelling gets reused.
// Free text still goes: nothing is picked unless the user moves to a suggestion (arrows) or presses one. Escape closes
// the list before it reverts the text.
export function SuggestedInput({ type, field, recordId, value, onChange, onCommit, children }: SuggestedInputProps) {
  const used = useUsedValues(type, field, recordId);
  const input = useRef<HTMLTextAreaElement>(null);
  const listId = useId();
  const touch = useBelow("md");
  const [typing, setTyping] = useState(false);
  const [active, setActive] = useState(-1);
  const suggestions = typing ? suggestionsFor(used, value) : [];
  const open = suggestions.length > 0;
  const current = active < suggestions.length ? active : -1;
  const optionId = (index: number) => `${listId}-${index}`;

  function close() {
    setTyping(false);
    setActive(-1);
  }

  function press(suggestion: string) {
    close();
    if (onCommit) onCommit(suggestion);
    else onChange(suggestion);
    input.current?.blur();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (isComposing(event)) return;
    if (!open) {
      // Escape reverts the text, which must not bring the list back.
      if (event.key === "Escape") close();
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      // Steps through the options and back to none, the typed text.
      const stops = suggestions.length + 1;
      setActive(((current + 1 + (event.key === "ArrowDown" ? 1 : -1) + stops) % stops) - 1);
    } else if (event.key === "Escape") {
      event.stopPropagation();
      close();
    } else if (event.key === "Enter") {
      // The chosen option becomes the value, which the field's own Enter then saves.
      const chosen = suggestions[current];
      if (chosen !== undefined) onChange(chosen);
      close();
    }
  }

  return (
    <Popover open={open} onOpenChange={(next) => !next && close()} modal={false}>
      <PopoverAnchor virtualRef={input} />
      {children({
        ref: input,
        role: "combobox",
        "aria-autocomplete": "list",
        "aria-expanded": open,
        "aria-controls": listId,
        "aria-activedescendant": current >= 0 ? optionId(current) : undefined,
        onKeyDown,
        onInput: () => {
          setTyping(true);
          setActive(-1);
        },
        onBlur: close,
      })}
      <PopoverContent
        id={listId}
        role="listbox"
        aria-label={`${field.label} used before`}
        align="start"
        collisionPadding={pageGutter()}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        // The box's own keys handle Escape, so it closes the list without reverting the text.
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => {
          if (event.target instanceof Node && input.current?.contains(event.target)) event.preventDefault();
        }}
        className="w-[clamp(var(--spacing-picker-menu),var(--radix-popover-trigger-width),var(--spacing-picker-menu-max))] max-w-(--radix-popover-content-available-width) gap-0 rounded-menu p-menu-pad ring-0"
      >
        {suggestions.map((suggestion, index) => (
          // Pressing one keeps focus in the box, so the box does not save its half-typed text before the pick.
          // biome-ignore lint/a11y/useKeyWithClickEvents: the box's arrows and Enter reach every option; options take no focus.
          <div
            key={suggestion}
            id={optionId(index)}
            role="option"
            tabIndex={-1}
            aria-selected={index === current}
            className={cn(pickerRow(touch), "cursor-default aria-selected:bg-muted")}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => press(suggestion)}
          >
            <PickerItemName name={suggestion} />
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}
