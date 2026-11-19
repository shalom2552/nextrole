import { copy } from "@nextrole/shared";
import { SlidersHorizontalIcon } from "lucide-react";
import { Slot } from "radix-ui";
import { useState } from "react";
import { CommandItem } from "@/components/ui/command";
import { InlineField } from "../components/InlineField";
import { useDialogStack, useDialogView } from "../components/ResponsiveDialog";
import { cn } from "@/lib/utils";
import { PickerCommand, PickerError, PickerFooterAction, PickerList, PickerLoading, PickerRetry, pickerItem, sheetLists, sheetRules } from "../components/picker/PickerMenu";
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

export function ChoiceField<V extends string>({ id, label, value, placeholder = copy.fields.choose.placeholder, choices, onSave, error, display, footer, more }: ChoiceFieldProps<V>) {
  const [open, setOpen] = useState(false);
  const { touch } = usePickerSheet();
  const stack = useDialogStack();
  const item = pickerItem(touch);
  const failure = more ? loadFailure(more.load) : null;
  const pending = more !== undefined && more.load.data === undefined && !failure;

  return (
    <InlineField<V | null> id={id} value={value} saveOn="change" error={error} onSave={(next) => (next === null ? null : onSave(next))}>
      {(control) => {
        const shown = display ?? choices.find((choice) => choice.value === control.value)?.label;
        // A set value the loaded choices do not name may be one still to come, so it never reads as unset.
        const unnamed = shown === undefined && control.value !== null;
        const trigger = (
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
        );
        // On a phone inside a sheet the choices open as the sheet's next view, which shows them all; a popover over the
        // sheet showed six of eleven types, the ones that ask for more under a scroll. The view shows the choices as
        // they are when it opens, so choices still loading, or that failed to, stay in the popover, which follows them.
        if (touch && stack && !pending && !failure) {
          return (
            <Slot.Root
              onClick={() =>
                stack.push({
                  title: label,
                  content: <ChoiceView label={label} value={control.value} choices={choices} footer={footer} onPick={control.onChange} />,
                })
              }
            >
              {trigger}
            </Slot.Root>
          );
        }
        return (
          <PickerSurface
            open={open}
            onOpenChange={setOpen}
            title={label}
            slot="option-picker"
            trigger={trigger}
          >
            {() => (
              <PickerCommand defaultValue={control.value ?? undefined}>
                {failure && <PickerError error={failure} fallback={more?.failed ?? ""} />}
                <PickerList label={label} touch={touch}>
                  {pending && <PickerLoading label={copy.common.loading} />}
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

interface ChoiceViewProps<V extends string> {
  label: string;
  value: V | null;
  choices: readonly { value: V; label: string }[];
  footer?: { label: string; onSelect: () => void };
  onPick: (value: V) => void;
}

// The choices as a sheet's pushed view, laid out as the phone's picker sheet. A pick goes back to the view it came from.
function ChoiceView<V extends string>({ label, value, choices, footer, onPick }: ChoiceViewProps<V>) {
  const view = useDialogView();
  return (
    <div data-slot="option-picker" className={cn("flex min-h-0 flex-1 flex-col overflow-y-auto px-display-x pt-menu-pad pb-dialog-y [--picker-x:var(--spacing-display-x)]", sheetRules, sheetLists)}>
      <PickerCommand defaultValue={value ?? undefined}>
        <PickerList label={label} touch>
          {choices.map((choice) => (
            <CommandItem
              key={choice.value}
              value={choice.value}
              data-checked={choice.value === value}
              onSelect={() => {
                view.close();
                onPick(choice.value);
              }}
              className={pickerItem(true)}
            >
              <span className="min-w-0 truncate">{choice.label}</span>
            </CommandItem>
          ))}
        </PickerList>
        {footer && (
          <PickerFooterAction
            label={footer.label}
            icon={SlidersHorizontalIcon}
            touch
            onSelect={() => {
              view.close();
              footer.onSelect();
            }}
          />
        )}
      </PickerCommand>
    </div>
  );
}
