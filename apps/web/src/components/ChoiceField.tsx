import { copy } from "@nextrole/shared";
import { SlidersHorizontalIcon } from "lucide-react";
import { Slot } from "radix-ui";
import { type ReactElement, type ReactNode, useState } from "react";
import { InlineField } from "./InlineField";
import { useDialogStack, useDialogView } from "./ResponsiveDialog";
import {
  matchesName,
  PickerChoiceItem,
  PickerCommand,
  PickerCreateItem,
  PickerEmpty,
  PickerError,
  PickerFooterAction,
  PickerList,
  PickerLoading,
  PickerNoneItem,
  PickerRetry,
} from "./picker/PickerMenu";
import { PickerSearch } from "./picker/PickerSearch";
import { PickerSurface, SheetBody, usePickerSheet } from "./picker/PickerSurface";
import { PickerTrigger } from "./picker/PickerTrigger";
import { type LoadingQuery, loadFailure } from "../api/query-client";

export interface Choice<V extends string> {
  value: V;
  label: string;
  detail?: string;
  lead?: ReactNode;
}

interface ChoiceFooter {
  label: string;
  onSelect: () => void;
}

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
  onClear?: () => string | null | Promise<string | null>;
  error?: string;
  display?: string;
  footer?: ChoiceFooter;
  search?: ChoiceSearch<V>;
  more?: { load: LoadingQuery; failed: string };
  className?: string;
}

export function ChoiceField<V extends string>({
  id,
  label,
  value,
  placeholder = copy.fields.choose.placeholder,
  choices,
  onSave,
  onClear,
  error,
  display,
  footer,
  search,
  more,
  className,
}: ChoiceFieldProps<V>) {
  const failure = more ? loadFailure(more.load) : null;
  const pending = more !== undefined && more.load.data === undefined && !failure;

  return (
    <InlineField<V | null> id={id} value={value} saveOn="change" error={error} className={className} onSave={(next) => (next !== null ? onSave(next) : onClear ? onClear() : null)}>
      {(control) => {
        const shown = display ?? choices.find((choice) => choice.value === control.value)?.label;
        const unnamed = shown === undefined && control.value !== null;
        return (
          <ChoicePicker
            label={label}
            value={control.value}
            choices={choices}
            footer={footer}
            search={search}
            clearable={onClear !== undefined}
            load={more && { pending, failure, failed: more.failed, retry: () => void more.load.refetch() }}
            onPick={control.onChange}
            trigger={(open) => (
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
            )}
          />
        );
      }}
    </InlineField>
  );
}

interface ChoiceLoad {
  pending: boolean;
  failure: unknown;
  failed: string;
  retry: () => void;
}

interface ChoicePickerProps<V extends string> extends ChoiceViewProps<V> {
  trigger: (open: boolean) => ReactElement;
  load?: ChoiceLoad | undefined;
  align?: "start" | "end";
}

export function ChoicePicker<V extends string>({ trigger, load, align, ...view }: ChoicePickerProps<V>) {
  const [open, setOpen] = useState(false);
  const { touch } = usePickerSheet();
  const stack = useDialogStack();

  if (touch && stack && !load?.pending && !load?.failure) {
    return <Slot.Root onClick={() => stack.push({ title: view.label, content: <ChoiceView {...view} /> })}>{trigger(false)}</Slot.Root>;
  }
  return (
    <PickerSurface open={open} onOpenChange={setOpen} title={view.label} slot="option-picker" align={align} trigger={trigger(open)}>
      {() => <ChoiceMenu {...view} touch={touch} load={load} close={() => setOpen(false)} />}
    </PickerSurface>
  );
}

interface ChoiceViewProps<V extends string> {
  label: string;
  value: V | null;
  choices: readonly Choice<V>[];
  footer?: ChoiceFooter | undefined;
  search?: ChoiceSearch<V> | undefined;
  clearable?: boolean;
  onPick: (value: V | null) => void;
}

function ChoiceView<V extends string>(props: ChoiceViewProps<V>) {
  const view = useDialogView();
  return (
    <SheetBody slot="option-picker">
      <ChoiceMenu {...props} touch close={view.close} />
    </SheetBody>
  );
}

interface ChoiceMenuProps<V extends string> extends ChoiceViewProps<V> {
  touch: boolean;
  load?: ChoiceLoad | undefined;
  close: () => void;
}

function ChoiceMenu<V extends string>({ label, value, choices, footer, search, clearable, touch, load, close, onPick }: ChoiceMenuProps<V>) {
  const [typed, setTyped] = useState("");
  const name = typed.trim();
  const known = !load?.pending && !load?.failure;
  const create = search?.create;
  const canCreate = create !== undefined && known && name !== "" && !choices.some((choice) => choice.label.toLowerCase() === name.toLowerCase());

  function pick(next: V | null) {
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
        {clearable && typed === "" && <PickerNoneItem touch={touch} checked={value === null} onSelect={() => pick(null)} />}
        {choices.map((choice) => (
          <PickerChoiceItem
            key={choice.value}
            value={choice.value}
            keywords={choice.detail ? [choice.label, choice.detail] : [choice.label]}
            checked={choice.value === value}
            lead={choice.lead}
            name={choice.detail ? undefined : choice.label}
            touch={touch}
            onSelect={() => pick(choice.value)}
          >
            {choice.detail && (
              <>
                <span className="shrink-0">{choice.label}</span>{" "}
                <span className="min-w-0 truncate text-muted-foreground">{choice.detail}</span>
              </>
            )}
          </PickerChoiceItem>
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
