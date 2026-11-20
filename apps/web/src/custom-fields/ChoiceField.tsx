import { copy } from "@nextrole/shared";
import { SlidersHorizontalIcon } from "lucide-react";
import { Slot } from "radix-ui";
import { useState } from "react";
import { CommandItem } from "@/components/ui/command";
import { InlineField } from "../components/InlineField";
import { useDialogStack, useDialogView } from "../components/ResponsiveDialog";
import { cn } from "@/lib/utils";
import {
  matchesName,
  PickerCommand,
  PickerCreateItem,
  PickerEmpty,
  PickerError,
  PickerFooterAction,
  PickerList,
  PickerLoading,
  PickerRetry,
  pickerItem,
  sheetLists,
  sheetRules,
} from "../components/picker/PickerMenu";
import { PickerSearch } from "../components/picker/PickerSearch";
import { PickerSurface, usePickerSheet } from "../components/picker/PickerSurface";
import { PickerTrigger } from "../components/picker/PickerTrigger";
import { type LoadingQuery, loadFailure } from "../api/query-client";

interface Choice<V extends string> {
  value: V;
  label: string;
}

interface ChoiceFooter {
  label: string;
  onSelect: () => void;
}

// A search row over the choices. With `create`, text that names no choice offers a row that picks `value(text)`.
export interface ChoiceSearch<V extends string> {
  name: string;
  placeholder: string;
  create?: { label: (typed: string) => string; value: (typed: string) => V };
}

interface ChoiceFieldProps<V extends string> {
  id: string;
  label: string;
  value: V | null;
  placeholder?: string;
  choices: readonly Choice<V>[];
  onSave: (value: V) => string | null | Promise<string | null>;
  error?: string;
  display?: string;
  footer?: ChoiceFooter;
  search?: ChoiceSearch<V>;
  // The load some of the choices come with, and what to say when it fails: until it is in, they are missing, so the
  // picker says so.
  more?: { load: LoadingQuery; failed: string };
}

export function ChoiceField<V extends string>({ id, label, value, placeholder = copy.fields.choose.placeholder, choices, onSave, error, display, footer, search, more }: ChoiceFieldProps<V>) {
  const [open, setOpen] = useState(false);
  const { touch } = usePickerSheet();
  const stack = useDialogStack();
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
            placeholder={unnamed && failure ? copy.optionLists.picker.notLoaded : placeholder}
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
                  content: <ChoiceView label={label} value={control.value} choices={choices} footer={footer} search={search} onPick={control.onChange} />,
                })
              }
            >
              {trigger}
            </Slot.Root>
          );
        }
        return (
          <PickerSurface open={open} onOpenChange={setOpen} title={label} slot="option-picker" trigger={trigger}>
            {() => (
              <ChoiceMenu
                label={label}
                value={control.value}
                choices={choices}
                footer={footer}
                search={search}
                touch={touch}
                load={more && { pending, failure, failed: more.failed, retry: () => void more.load.refetch() }}
                close={() => setOpen(false)}
                onPick={control.onChange}
              />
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
  choices: readonly Choice<V>[];
  footer?: ChoiceFooter;
  search?: ChoiceSearch<V>;
  onPick: (value: V) => void;
}

// The choices as a sheet's pushed view, laid out as the phone's picker sheet. A pick goes back to the view it came from.
function ChoiceView<V extends string>(props: ChoiceViewProps<V>) {
  const view = useDialogView();
  return (
    <div data-slot="option-picker" className={cn("flex min-h-0 flex-1 flex-col overflow-y-auto px-display-x pt-menu-pad pb-dialog-y [--picker-x:var(--spacing-display-x)]", sheetRules, sheetLists)}>
      <ChoiceMenu {...props} touch close={view.close} />
    </div>
  );
}

interface ChoiceMenuProps<V extends string> extends ChoiceViewProps<V> {
  touch: boolean;
  load?: { pending: boolean; failure: unknown; failed: string; retry: () => void };
  close: () => void;
}

function ChoiceMenu<V extends string>({ label, value, choices, footer, search, touch, load, close, onPick }: ChoiceMenuProps<V>) {
  const [typed, setTyped] = useState("");
  const item = pickerItem(touch);
  const name = typed.trim();
  const known = !load?.pending && !load?.failure;
  const create = search?.create;
  const canCreate = create !== undefined && known && name !== "" && !choices.some((choice) => choice.label.toLowerCase() === name.toLowerCase());

  function pick(next: V) {
    close();
    onPick(next);
  }

  return (
    <PickerCommand filter={matchesName} defaultValue={value ?? undefined}>
      {search && <PickerSearch value={typed} onValueChange={setTyped} name={search.name} label={copy.optionLists.picker.searchLabel(label)} placeholder={search.placeholder} />}
      {load?.failure ? <PickerError error={load.failure} fallback={load.failed} /> : null}
      <PickerList label={label} touch={touch}>
        {search && known && !canCreate && <PickerEmpty />}
        {load?.pending && <PickerLoading label={copy.common.loading} />}
        {load?.failure ? <PickerRetry touch={touch} onRetry={load.retry} /> : null}
        {choices.map((choice) => (
          <CommandItem key={choice.value} value={choice.value} keywords={[choice.label]} data-checked={choice.value === value} onSelect={() => pick(choice.value)} className={item}>
            <span className="min-w-0 truncate">{choice.label}</span>
          </CommandItem>
        ))}
        {canCreate && <PickerCreateItem label={create.label(name)} touch={touch} onSelect={() => pick(create.value(name))} />}
      </PickerList>
      {footer && (
        <PickerFooterAction
          label={footer.label}
          icon={SlidersHorizontalIcon}
          touch={touch}
          onSelect={() => {
            close();
            footer.onSelect();
          }}
        />
      )}
    </PickerCommand>
  );
}
