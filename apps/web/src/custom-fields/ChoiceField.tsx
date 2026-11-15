import { SlidersHorizontalIcon } from "lucide-react";
import { useState } from "react";
import { CommandItem } from "@/components/ui/command";
import { InlineField } from "../components/InlineField";
import { PickerCommand, PickerFooterAction, PickerList, pickerItem } from "../components/picker/PickerMenu";
import { PickerSurface, usePickerSheet } from "../components/picker/PickerSurface";
import { PickerTrigger } from "../components/picker/PickerTrigger";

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
  const item = pickerItem(touch);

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
              <PickerTrigger
                role="combobox"
                id={control.id}
                aria-label={label}
                aria-expanded={open}
                aria-invalid={control.invalid || undefined}
                aria-describedby={control.describedBy}
                text={shown}
                placeholder={placeholder}
              />
            }
          >
            {() => (
              <PickerCommand>
                <PickerList touch={touch} capped={false}>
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
                </PickerList>
                {footer && (
                  <PickerFooterAction
                    label={footer.label}
                    icon={SlidersHorizontalIcon}
                    touch={touch}
                    onSelect={() => {
                      setOpen(false);
                      footer.onSelect();
                    }}
                  />
                )}
              </PickerCommand>
            )}
          </PickerSurface>
        );
      }}
    </InlineField>
  );
}
