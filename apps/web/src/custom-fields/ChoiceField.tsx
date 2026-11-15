import { ChevronDownIcon, SlidersHorizontalIcon } from "lucide-react";
import { useState } from "react";
import { Command, CommandItem, CommandList } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { InlineField } from "../components/InlineField";
import { PickerSurface, pickerItem, usePickerSheet } from "../components/picker/PickerSurface";

interface ChoiceFieldProps<V extends string> {
  id: string;
  label: string;
  value: V | null;
  placeholder?: string;
  choices: readonly { value: V; label: string }[];
  onSave: (value: V) => string | null | Promise<string | null>;
  error?: string;
  display?: string;
  footer?: { label: string; onSelect: () => void };
}

export function ChoiceField<V extends string>({ id, label, value, placeholder = "Choose", choices, onSave, error, display, footer }: ChoiceFieldProps<V>) {
  const [open, setOpen] = useState(false);
  const { touch } = usePickerSheet();
  const item = cn(pickerItem, touch && "min-h-picker-item-phone");

  return (
    <InlineField<V | null> id={id} value={value} saveOn="change" error={error} onSave={(next) => (next === null ? null : onSave(next))}>
      {(control) => {
        const shown = display ?? choices.find((choice) => choice.value === control.value)?.label;
        return (
          <PickerSurface
            open={open}
            onOpenChange={setOpen}
            title={label}
            slot="option-picker"
            trigger={
              <button
                type="button"
                role="combobox"
                data-slot="option-picker-trigger"
                id={control.id}
                aria-label={label}
                aria-expanded={open}
                aria-invalid={control.invalid || undefined}
                aria-describedby={control.describedBy}
                title={shown}
                className="flex h-picker w-full min-w-0 items-center justify-between gap-icon-label rounded-item border border-input bg-background px-picker-x text-left text-body outline-none transition-colors hover:border-rule-strong focus-visible:border-primary focus-visible:ring-3 focus-visible:ring-primary-tint"
              >
                <span className={cn("min-w-0 truncate", !shown && "text-faint")}>{shown ?? placeholder}</span>
                <ChevronDownIcon className="size-picker-chevron shrink-0" />
              </button>
            }
          >
            {() => (
              <Command className="min-h-0 rounded-none! bg-transparent p-0">
                <CommandList className="min-h-0 scroll-py-0">
                  {choices.map((choice) => (
                    <CommandItem
                      key={choice.value}
                      value={choice.value}
                      data-checked={choice.value === control.value}
                      onSelect={() => {
                        setOpen(false);
                        control.onChange(choice.value);
                      }}
                      className={item}
                    >
                      <span className="min-w-0 truncate">{choice.label}</span>
                    </CommandItem>
                  ))}
                </CommandList>
                {footer && (
                  <>
                    <div className="-mx-menu-pad my-menu-pad h-px bg-border" />
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        footer.onSelect();
                      }}
                      className={cn(item, "flex w-full items-center text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted")}
                    >
                      <SlidersHorizontalIcon className="size-icon opacity-menu-icon" />
                      <span className="min-w-0 truncate">{footer.label}</span>
                    </button>
                  </>
                )}
              </Command>
            )}
          </PickerSurface>
        );
      }}
    </InlineField>
  );
}
