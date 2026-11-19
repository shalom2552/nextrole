import { copy, type Option, type OptionListDefinition, optionGroups } from "@nextrole/shared";
import { SlidersHorizontalIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { CommandGroup, CommandItem } from "@/components/ui/command";
import { showErrorToast } from "../undo/undo";
import { inputName } from "../components/native-input";
import { PickerSearch } from "../components/picker/PickerSearch";
import {
  matchesName,
  PickerCheckBox,
  PickerCommand,
  PickerCreateItem,
  PickerEmpty,
  PickerError,
  PickerRetry,
  PickerFooterAction,
  PickerItemName,
  PickerList,
  PickerLoading,
  PickerNoneItem,
  pickerItem,
} from "../components/picker/PickerMenu";
import { PickerSurface, usePickerSheet } from "../components/picker/PickerSurface";
import { PickerTrigger } from "../components/picker/PickerTrigger";
import { ResponsiveDialog, useDialogStack } from "../components/ResponsiveDialog";
import { loadFailure } from "../api/query-client";
import { listDescription, optionsNotLoaded, useAddOption, useOptionList } from "./api";
import { useOptionHex } from "./colors";
import { ColorDot } from "./OptionBadge";
import { OptionListDialogView } from "./OptionListEditor";

const text = copy.optionLists.picker;

interface PickerBase {
  definition: OptionListDefinition;
  label: string;
  placeholder?: string;
  id?: string;
  describedBy?: string;
  // Picks from the list as it is: no create row, no "Edit list" (a Stage history fix is no place to make a Stage).
  pickOnly?: boolean;
  className?: string;
  // Opens the menu in place of the boxed trigger (a bulk action's button). It names itself.
  trigger?: ReactElement;
}

interface SinglePickerProps extends PickerBase {
  multiple?: false;
  // Never empty once saved, so None is no choice.
  required?: boolean;
  // Undefined when the records it sets hold different values, so no row reads as checked.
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
  const stack = useDialogStack();
  const { touch, sheet } = usePickerSheet();

  const options = list.data ?? [];
  const selected = props.multiple ? props.value : props.value ? [props.value] : [];
  // A set value whose list has not loaded shows that, not the empty placeholder, so it never reads as missing.
  const unnamed = selected.length > 0 && list.data === undefined;
  const failure = loadFailure(list);
  const chosen = options.filter((option) => selected.includes(option.id));
  const names = chosen.map((option) => option.name).join(", ");
  const hexOf = useOptionHex(definition);
  const dotHex = chosen.length === 1 && chosen[0] ? hexOf(chosen[0].color) : undefined;

  const menu = (inSheet: boolean) => (
    <PickerMenu {...props} options={options} list={list} touch={touch} close={() => setOpen(false)} onEdit={inSheet ? undefined : openEditor} />
  );

  // Inside a dialog, the editor is pushed on top of the form, which keeps its draft; elsewhere it opens in its own.
  function openEditor() {
    setOpen(false);
    if (stack) stack.push({ title: definition.title, description: listDescription(definition), content: <OptionListDialogView definition={definition} /> });
    else setEditing(true);
  }

  const trigger = props.trigger ?? (
    <PickerTrigger
      role="combobox"
      id={id}
      aria-label={label}
      aria-describedby={describedBy}
      aria-expanded={open}
      text={names}
      placeholder={unnamed && failure ? optionsNotLoaded : placeholder}
      loading={unnamed && !failure}
      leading={dotHex && <ColorDot hex={dotHex} className="size-option-dot" />}
      className={className}
    />
  );

  return (
    <>
      <PickerSurface open={open} onOpenChange={setOpen} title={label} trigger={trigger} slot="option-picker">
        {menu}
      </PickerSurface>
      {!stack && !sheet && (
        <ResponsiveDialog open={editing} onOpenChange={setEditing} title={definition.title} description={listDescription(definition)}>
          <OptionListDialogView definition={definition} />
        </ResponsiveDialog>
      )}
    </>
  );
}

// The menu alone, for a surface that holds more than one picker (a bulk Set field's list of fields).
export function OptionPickerMenu(props: SinglePickerProps & { touch: boolean }) {
  const list = useOptionList(props.definition);
  return <PickerMenu {...props} options={list.data ?? []} list={list} />;
}

// A heading over each group's rows (a Stage's category), set as a menu's note so the rows keep their own edges.
const groupLook =
  "p-0 **:[[cmdk-group-heading]]:px-picker-item-x **:[[cmdk-group-heading]]:pt-picker-item-y **:[[cmdk-group-heading]]:pb-0 **:[[cmdk-group-heading]]:text-menu-note **:[[cmdk-group-heading]]:text-faint";

type PickerMenuProps = OptionPickerProps & {
  options: Option[];
  list: ReturnType<typeof useOptionList>;
  touch: boolean;
  // Absent where the surface around the menu closes on a pick itself (a bulk Set field).
  close?: () => void;
  // Absent in the phone's sheet, which is its own dialog and so pushes the editor onto its own stack.
  onEdit?: () => void;
};

function PickerMenu(props: PickerMenuProps) {
  const { definition, label, pickOnly = false, options, list, touch, close, onEdit } = props;
  const addOption = useAddOption(definition);
  const stack = useDialogStack();
  const [search, setSearch] = useState("");
  const item = pickerItem(touch);

  const selected = props.multiple ? props.value : props.value ? [props.value] : [];
  const typed = search.trim();
  const known = list.data !== undefined;
  const failure = loadFailure(list);
  const canCreate = !pickOnly && known && typed !== "" && !options.some((option) => option.name.toLowerCase() === typed.toLowerCase());
  const groups = optionGroups(definition, options);
  const hexOf = useOptionHex(definition);

  const optionItem = (option: Option) => {
    const hex = hexOf(option.color);
    return (
    <CommandItem
      key={option.id}
      value={option.id}
      keywords={[option.name]}
      data-checked={!props.multiple && selected.includes(option.id)}
      aria-checked={props.multiple ? selected.includes(option.id) : undefined}
      onSelect={() => choose(option.id)}
      className={item}
    >
      {props.multiple && <PickerCheckBox checked={selected.includes(option.id)} />}
      {hex && <ColorDot hex={hex} className="size-option-dot" />}
      <PickerItemName name={option.name} />
    </CommandItem>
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
      const { data } = await addOption.mutateAsync(typed);
      setSearch("");
      choose(data.id);
    } catch (failure) {
      showErrorToast(failure, text.addError(typed));
    }
  }

  function edit() {
    if (onEdit) onEdit();
    else stack?.push({ title: definition.title, description: listDescription(definition), content: <OptionListDialogView definition={definition} /> });
  }

  return (
    // Opens on the current choice, scrolled to it, so a long list's later value (a closed Stage) is in view.
    <PickerCommand filter={matchesName} defaultValue={props.multiple ? undefined : (props.value ?? undefined)}>
      <PickerSearch
        value={search}
        onValueChange={setSearch}
        name={inputName(definition.slug, "search")}
        label={text.searchLabel(label)}
        placeholder={pickOnly ? text.search : text.searchOrCreate}
      />
      {failure && <PickerError error={failure} fallback={text.loadError(definition.labels)} />}
      <PickerList label={label} touch={touch}>
        {known && !canCreate && <PickerEmpty />}
        {!known && !failure && <PickerLoading label={text.loading} />}
        {failure && <PickerRetry touch={touch} onRetry={() => void list.refetch()} />}
        {!props.multiple && !props.required && search === "" && (
          <PickerNoneItem touch={touch} checked={props.value === null} onSelect={() => choose(null)} />
        )}
        {groups
          ? groups
              .filter((group) => group.options.length > 0)
              .map((group) => (
                <CommandGroup key={group.value} heading={group.label} className={groupLook}>
                  {group.options.map(optionItem)}
                </CommandGroup>
              ))
          : options.map(optionItem)}
        {canCreate && <PickerCreateItem label={text.create(typed)} touch={touch} disabled={addOption.isPending} onSelect={create} />}
      </PickerList>
      {!pickOnly && <PickerFooterAction label={text.editList} icon={SlidersHorizontalIcon} touch={touch} onSelect={edit} />}
    </PickerCommand>
  );
}
