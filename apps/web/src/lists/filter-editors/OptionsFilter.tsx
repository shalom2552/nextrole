import { copy, type FilterOf, type ListField, type ListState, noneGroupKey } from "@nextrole/shared";
import { memo, useCallback, useRef, useState } from "react";
import { CommandItem } from "@/components/ui/command";
import { inputName } from "../../components/native-input";
import { SegmentedControl, segmentedFill } from "../../components/SegmentedControl";
import { useOptionColors } from "../../option-lists/colors";
import { ColorDot } from "../../option-lists/OptionBadge";
import { PickerSearch } from "../../components/picker/PickerSearch";
import { matchesName, PickerCheckBox, PickerCommand, PickerEmpty, PickerItemName, PickerList, pickerItem } from "../../components/picker/PickerMenu";
import { dropFilter, type FilterEditorProps, type FilterUi, filterFor, putFilter, searchPast } from "./filter-change";

const words = copy.lists.filter;

type Condition = "is" | "isNot";

const conditions = [
  { value: "is", label: words.is },
  { value: "isNot", label: words.isNot },
] as const;

const noneOf = (field: ListField) => (field.required ? undefined : field.grouping?.noneLabel);

type Change = Partial<Pick<FilterOf<"options">, "ids" | "not" | "empty">>;

function changed(field: string, state: ListState, change: Change, not: boolean): Pick<ListState, "filters"> {
  const current = filterFor(state, field);
  const held = current?.type === "options" ? current : { ids: [], not: not || undefined, empty: undefined };
  const next = { ids: change.ids ?? held.ids, not: "not" in change ? change.not : held.not, empty: "empty" in change ? change.empty : held.empty };
  if (next.ids.length === 0 && !next.empty) return dropFilter(field)(state);
  return putFilter({ field, type: "options", ids: next.ids, ...(next.not && { not: true }), ...(next.empty && { empty: true }) })(state);
}

interface ChoiceProps {
  id: string;
  name: string;
  hex: string | false | undefined;
  checked: boolean;
  className: string;
  onToggle: (id: string) => void;
}

const Choice = memo(function Choice({ id, name, hex, checked, className, onToggle }: ChoiceProps) {
  return (
    <CommandItem value={id} keywords={[name]} aria-checked={checked} onSelect={() => onToggle(id)} className={className}>
      <PickerCheckBox checked={checked} />
      {hex && <ColorDot hex={hex} className="size-option-dot" />}
      <PickerItemName name={name} />
    </CommandItem>
  );
});

function OptionsFilter({ field, filter, context, touch, onChange }: FilterEditorProps<"options">) {
  const [search, setSearch] = useState("");
  const [drafted, setDrafted] = useState<Condition>(() => (filter?.not ? "isNot" : "is"));
  const options = field.options?.(context) ?? [];
  const chosen = filter?.ids ?? [];
  const condition: Condition = filter ? (filter.not ? "isNot" : "is") : drafted;
  const none = noneOf(field);
  const item = pickerItem(touch);
  const colorOf = useOptionColors();
  const list = field.field?.kind === "singleOption" || field.field?.kind === "multiOption" ? field.field.list : undefined;
  const choices = options.length + (none === undefined ? 0 : 1);

  function change(next: Change) {
    onChange((state) => changed(field.key, state, next, condition === "isNot"));
  }

  function toggle(id: string) {
    onChange((state) => {
      const current = filterFor(state, field.key);
      const ids = current?.type === "options" ? current.ids : [];
      return changed(field.key, state, { ids: ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id] }, condition === "isNot");
    });
  }

  const toggleRef = useRef(toggle);
  toggleRef.current = toggle;
  const onToggle = useCallback((id: string) => toggleRef.current(id), []);

  function choose(next: Condition) {
    setDrafted(next);
    if (filter) change({ not: next === "isNot" || undefined });
  }

  return (
    <PickerCommand filter={matchesName}>
      <div className="shrink-0 px-picker-item-x py-picker-item-y">
        <SegmentedControl label={words.condition} options={conditions} value={condition} onChange={choose} className={segmentedFill} />
      </div>
      {choices > searchPast && (
        <PickerSearch value={search} onValueChange={setSearch} name={inputName("filters", `${field.key}-search`)} label={words.searchOptions(field.label)} placeholder={copy.common.search} />
      )}
      <PickerList label={field.label} touch={touch}>
        <PickerEmpty>{choices === 0 ? words.noOptions : undefined}</PickerEmpty>
        {none !== undefined && (
          <CommandItem value={noneGroupKey} keywords={[none]} aria-checked={filter?.empty === true} onSelect={() => change({ empty: filter?.empty ? undefined : true })} className={item}>
            <PickerCheckBox checked={filter?.empty === true} />
            <PickerItemName name={none} />
          </CommandItem>
        )}
        {options.map((option) => (
          <Choice
            key={option.id}
            id={option.id}
            name={option.name}
            hex={list && option.color !== undefined && colorOf(list, option.color)}
            checked={chosen.includes(option.id)}
            className={item}
            onToggle={onToggle}
          />
        ))}
      </PickerList>
    </PickerCommand>
  );
}

export const optionsFilter: FilterUi<"options"> = {
  condition: (filter, field, context) => {
    const names = (field.options?.(context) ?? []).filter((option) => filter.ids.includes(option.id)).map((option) => option.name);
    if (names.length < filter.ids.length) return words.picked([words.chosen(filter.ids.length + (filter.empty ? 1 : 0))], { not: filter.not });
    return words.picked(names, { not: filter.not, empty: filter.empty });
  },
  Editor: OptionsFilter,
};
