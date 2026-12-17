import { copy, list as listOf, type Option, type OptionListDefinition, optionGroups } from "@nextrole/shared";
import { SlidersHorizontalIcon } from "lucide-react";
import { type ReactElement, type RefObject, useRef, useState } from "react";
import { CommandGroup } from "@/components/ui/command";
import { showErrorToast } from "../undo/undo";
import { inputName } from "../components/native-input";
import { PickerSearch } from "../components/picker/PickerSearch";
import {
  matchesName,
  PickerChoiceItem,
  PickerCommand,
  PickerCreateItem,
  PickerEmpty,
  PickerError,
  PickerRetry,
  PickerFooterAction,
  pickerGroup,
  PickerList,
  PickerLoading,
  PickerNoneItem,
} from "../components/picker/PickerMenu";
import { PickerSurface, usePickerSheet } from "../components/picker/PickerSurface";
import { PickerTrigger } from "../components/picker/PickerTrigger";
import { ResponsiveDialog, useDialogStack } from "../components/ResponsiveDialog";
import { loadFailure } from "../api/query-client";
import { useAddOption, useOptionList } from "./api";
import { listEditView } from "./ListEditView";
import { isColored, useOptionHex } from "./colors";
import { ColorDot, ColorOption } from "./OptionBadge";

const text = copy.optionLists.picker;

interface PickerBase {
  definition: OptionListDefinition;
  label: string;
  placeholder?: string;
  id?: string;
  describedBy?: string;
  pickOnly?: boolean;
  className?: string;
  trigger?: ReactElement;
}

interface SinglePickerProps extends PickerBase {
  multiple?: false;
  required?: boolean;
  value: string | null | undefined;
  onChange: (value: string | null) => void;
}

interface MultiPickerProps extends PickerBase {
  multiple: true;
  value: readonly string[];
  onChange: (value: string[]) => void;
}

type OptionPickerProps = SinglePickerProps | MultiPickerProps;

export function OptionPicker(props: OptionPickerProps) {
  const { definition, label, placeholder = copy.common.none, id, describedBy, className } = props;
  const list = useOptionList(definition);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const openEditorAfterClose = useRef(false);
  const stack = useDialogStack();
  const { touch, sheet } = usePickerSheet();

  const options = list.data ?? [];
  const selected = props.multiple ? props.value : props.value ? [props.value] : [];
  const unnamed = selected.length > 0 && list.data === undefined;
  const failure = loadFailure(list);
  const chosen = options.filter((option) => selected.includes(option.id));
  const names = chosen.map((option) => option.name).join(", ");
  const hexOf = useOptionHex(definition);
  const dotHex = chosen.length === 1 && chosen[0] ? hexOf(chosen[0].color) : undefined;
  const dotNames =
    chosen.length > 1 && isColored(definition) ? (
      <>
        <span aria-hidden className="inline-flex max-w-full items-center gap-chips align-top">
          {chosen.map((option, index) => (
            <ColorOption key={option.id} name={option.name} hex={hexOf(option.color)} className={index < chosen.length - 1 ? "shrink-0" : undefined} />
          ))}
        </span>
        <span className="sr-only">
          {listOf(
            chosen.map((option) => option.name),
            "and",
          )}
        </span>
      </>
    ) : undefined;

  const latest = useRef(props);
  latest.current = props;
  const menu = (inSheet: boolean, close: () => void) =>
    inSheet && stack ? <PushedMenu latest={latest} close={close} /> : <PickerMenu {...props} options={options} list={list} touch={touch} close={close} onEdit={inSheet ? undefined : openEditor} />;
  const view = listEditView(definition);

  function openEditor() {
    openEditorAfterClose.current = true;
    setOpen(false);
  }

  function afterPickerClose() {
    if (!openEditorAfterClose.current) return;
    openEditorAfterClose.current = false;
    if (stack) stack.push(view);
    else setEditing(true);
    return true;
  }

  const trigger = props.trigger ?? (
    <PickerTrigger
      role="combobox"
      id={id}
      aria-label={label}
      aria-describedby={describedBy}
      aria-expanded={open}
      text={names}
      placeholder={unnamed && failure ? copy.optionLists.picker.notLoaded : placeholder}
      loading={unnamed && !failure}
      leading={dotHex && <ColorDot hex={dotHex} className="size-option-dot" />}
      display={dotNames}
      className={className}
    />
  );

  return (
    <>
      <PickerSurface open={open} onOpenChange={setOpen} title={label} trigger={trigger} slot="option-picker" dialogView="list" afterClose={afterPickerClose}>
        {menu}
      </PickerSurface>
      {!stack && !sheet && (
        <ResponsiveDialog open={editing} onOpenChange={setEditing} title={view.title} description={view.description} heading={view.heading}>
          {view.content}
        </ResponsiveDialog>
      )}
    </>
  );
}

export function OptionPickerMenu(props: OptionPickerProps & { touch: boolean; close?: () => void }) {
  const list = useOptionList(props.definition);
  return <PickerMenu {...props} options={list.data ?? []} list={list} />;
}

function PushedMenu({ latest, close }: { latest: RefObject<OptionPickerProps>; close: () => void }) {
  const [props] = useState(latest.current);
  const [values, setValues] = useState(props.multiple ? props.value : []);
  if (!props.multiple) return <OptionPickerMenu {...props} touch close={close} />;

  function change(next: string[]) {
    setValues(next);
    if (latest.current.multiple) latest.current.onChange(next);
  }
  return <OptionPickerMenu {...props} value={values} onChange={change} touch />;
}

type PickerMenuProps = OptionPickerProps & {
  options: Option[];
  list: ReturnType<typeof useOptionList>;
  touch: boolean;
  close?: () => void;
  onEdit?: () => void;
};

function PickerMenu(props: PickerMenuProps) {
  const { definition, label, pickOnly = false, options, list, touch, close, onEdit } = props;
  const addOption = useAddOption(definition);
  const stack = useDialogStack();
  const [search, setSearch] = useState("");

  const selected = props.multiple ? props.value : props.value ? [props.value] : [];
  const typed = search.trim();
  const known = list.data !== undefined;
  const failure = loadFailure(list);
  const canCreate = !pickOnly && known && typed !== "" && !options.some((option) => option.name.toLowerCase() === typed.toLowerCase());
  const groups = optionGroups(definition, options);
  const hexOf = useOptionHex(definition);

  const optionItem = (option: Option, group?: string) => {
    const hex = hexOf(option.color);
    return (
      <PickerChoiceItem
        key={option.id}
        value={option.id}
        keywords={group === undefined ? [option.name] : [option.name, group]}
        checked={selected.includes(option.id)}
        box={props.multiple}
        lead={hex ? <ColorDot hex={hex} className="size-option-dot" /> : undefined}
        name={option.name}
        touch={touch}
        onSelect={() => choose(option.id)}
      />
    );
  };

  function choose(id: string | null) {
    if (props.multiple) {
      if (id === null) return;
      props.onChange(props.value.includes(id) ? props.value.filter((other) => other !== id) : [...props.value, id]);
      return;
    }
    props.onChange(id);
    close?.();
  }

  async function create() {
    try {
      const { data } = await addOption.mutateAsync({ name: typed });
      setSearch("");
      choose(data.id);
    } catch (failure) {
      showErrorToast(failure, text.addError(typed));
    }
  }

  function edit() {
    if (onEdit) onEdit();
    else stack?.push(listEditView(definition));
  }

  return (
    <PickerCommand filter={matchesName} defaultValue={props.multiple ? undefined : (props.value ?? undefined)}>
      <PickerSearch value={search} onValueChange={setSearch} name={inputName(definition.slug, "search")} label={text.searchLabel(label)} placeholder={pickOnly ? text.search : text.searchOrCreate} />
      {failure && <PickerError error={failure} title={text.loadError(definition.labels)} />}
      <PickerList label={label} touch={touch}>
        {known && <PickerEmpty />}
        {!known && !failure && <PickerLoading label={text.loading} />}
        {failure && <PickerRetry touch={touch} onRetry={() => void list.refetch()} />}
        {!props.multiple && !props.required && search === "" && <PickerNoneItem touch={touch} checked={props.value === null} onSelect={() => choose(null)} />}
        {groups
          ? groups
              .filter((group) => group.options.length > 0)
              .map((group) => (
                <CommandGroup key={group.value} heading={group.label} className={pickerGroup}>
                  {group.options.map((option) => optionItem(option, group.label))}
                </CommandGroup>
              ))
          : options.map((option) => optionItem(option))}
        {canCreate && <PickerCreateItem label={text.create(typed)} touch={touch} disabled={addOption.isPending} onSelect={create} />}
      </PickerList>
      {!pickOnly && <PickerFooterAction label={text.editList} icon={SlidersHorizontalIcon} touch={touch} onSelect={edit} />}
    </PickerCommand>
  );
}
