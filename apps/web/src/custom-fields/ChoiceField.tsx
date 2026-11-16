import { SlidersHorizontalIcon } from "lucide-react";
import { useState } from "react";
import { CommandItem } from "@/components/ui/command";
import { InlineField } from "../components/InlineField";
import { PickerCommand, PickerError, PickerFooterAction, PickerList, PickerLoading, PickerRetry, pickerItem } from "../components/picker/PickerMenu";
import { PickerSurface, usePickerSheet } from "../components/picker/PickerSurface";
import { PickerTrigger } from "../components/picker/PickerTrigger";
import { type LoadingQuery, loadFailure } from "../api/query-client";
import { optionsNotLoaded } from "../option-lists/api";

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
  // The load some of the choices come with, and what to say when it fails: until it is in, they are missing, so the
  // picker says so.
  more?: { load: LoadingQuery; failed: string };
}

export function ChoiceField<V extends string>({ id, label, value, placeholder = "Choose", choices, onSave, error, display, footer, more }: ChoiceFieldProps<V>) {
  const [open, setOpen] = useState(false);
  const { touch } = usePickerSheet();
  const item = pickerItem(touch);
  const failure = more ? loadFailure(more.load) : null;
  const pending = more !== undefined && more.load.data === undefined && !failure;

  return (
    <InlineField<V | null> id={id} value={value} saveOn="change" error={error} onSave={(next) => (next === null ? null : onSave(next))}>
      {(control) => {
        const shown = display ?? choices.find((choice) => choice.value === control.value)?.label;
        // A set value the loaded choices do not name may be one still to come, so it never reads as unset.
        const unnamed = shown === undefined && control.value !== null;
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
                placeholder={unnamed && failure ? optionsNotLoaded : placeholder}
                loading={unnamed && pending}
              />
            }
          >
            {() => (
              <PickerCommand>
                {failure && <PickerError error={failure} fallback={more?.failed ?? ""} />}
                <PickerList label={label} touch={touch} capped={false}>
                  {pending && <PickerLoading label="Loading…" />}
                  {failure && <PickerRetry touch={touch} onRetry={() => void more?.load.refetch()} />}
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
