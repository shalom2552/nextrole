import type { FilterOf, FilterType, ListField, ListFilter } from "@jobtracker/shared";
import { FunnelIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CommandItem } from "@/components/ui/command";
import { inputName } from "../components/native-input";
import { PickerSearch } from "../components/picker/PickerSearch";
import { pickerStart } from "../components/picker/PickerSurface";
import { matchesName, PickerCommand, PickerEmpty, PickerList, pickerItem } from "../components/picker/PickerMenu";
import { dropFilter, type FilterEditorProps as FilterEditorPropsOf, filterFor, searchPast } from "./filter-editors/filter-change";
import { filterCondition, filterUiOf } from "./filter-editors/filter-ui";
import { SubViewHeader, SubViews } from "./SubViews";
import type { ListControls, ToolbarMenu, ToolbarMenuProps } from "./ToolbarMenu";

const title = "Filter";

export const filterMenu: ToolbarMenu = {
  id: "filter",
  title,
  // Used often enough to keep its own button on a phone, beside Display.
  display: false,
  face: ({ filters }) => {
    const count = filters.length;
    return count === 0
      ? { icon: FunnelIcon, text: title, name: title, value: "None" }
      : { icon: FunnelIcon, text: title, name: `${title}, ${count} active`, count, value: `${count} active` };
  },
  changed: ({ filters }) => (filters.length === 0 ? null : `filtered by ${filters.length} ${filters.length === 1 ? "filter" : "filters"}`),
  Body: FilterBody,
  className: "w-filter-menu",
};

interface FilterEditorProps {
  field: ListField;
  controls: ListControls;
  touch: boolean;
  onBack?: () => void;
  onRemoved: () => void;
}

// One field's filter: its name, Remove once a filter is on, and the editor for its type. Values apply as they read as a
// filter.
export function FilterEditor({ field, controls, touch, onBack, onRemoved }: FilterEditorProps) {
  const { state, context, onChange } = controls;
  const filter = filterFor(state, field.key);
  const remove = filter && (
    <Button
      variant="ghost"
      size="sm"
      className="text-muted-foreground"
      onClick={() => {
        onChange(dropFilter(field.key));
        onRemoved();
      }}
    >
      Remove filter
    </Button>
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SubViewHeader title={field.label} onBack={onBack} action={remove} />
      {field.filter && <TypeEditor type={field.filter} filter={filter} field={field} context={context} touch={touch} onChange={onChange} />}
    </div>
  );
}

type TypeEditorProps<T extends FilterType> = Omit<FilterEditorPropsOf<T>, "filter"> & { type: T; filter: ListFilter | undefined };

function TypeEditor<T extends FilterType>({ type, filter, ...props }: TypeEditorProps<T>) {
  const { Editor } = filterUiOf(type);
  return <Editor {...props} filter={filter?.type === type ? (filter as FilterOf<T>) : undefined} />;
}

const filterBy = "Filter by";

// The filterable fields, each with what its filter keeps; choosing one opens its editor.
function FilterBody({ touch, ...controls }: ToolbarMenuProps) {
  const { fields, state, context } = controls;
  const filterable = fields.filter((field) => field.filter !== null);
  const [active, setActive] = useState(() => filterable[0]?.key ?? "");
  const [search, setSearch] = useState("");
  const item = pickerItem(touch);

  return (
    <SubViews
      touch={touch}
      returnTo={touch ? "[cmdk-list]" : pickerStart}
      onBack={setActive}
      list={(open) => (
        <PickerCommand filter={matchesName} value={active} onValueChange={setActive}>
          {filterable.length > searchPast && (
            <PickerSearch value={search} onValueChange={setSearch} name={inputName("filters", "search")} label="Search fields" placeholder="Filter by…" touch={touch} />
          )}
          <PickerList label={filterBy} touch={touch}>
            <PickerEmpty>{filterable.length === 0 ? "No fields to filter by" : undefined}</PickerEmpty>
            {filterable.map((candidate) => {
              const applied = filterFor(state, candidate.key);
              return (
                <CommandItem key={candidate.key} value={candidate.key} keywords={[candidate.label]} onSelect={() => open(candidate.key)} className={item}>
                  <span className="min-w-0 truncate">{candidate.label}</span>
                  {applied && <span className="ml-auto min-w-0 truncate text-faint">{filterCondition(applied, candidate, context)}</span>}
                </CommandItem>
              );
            })}
          </PickerList>
        </PickerCommand>
      )}
    >
      {(key, back) => {
        const field = filterable.find((candidate) => candidate.key === key);
        return field && <FilterEditor key={field.key} field={field} controls={controls} touch={touch} onBack={back} onRemoved={back} />;
      }}
    </SubViews>
  );
}
