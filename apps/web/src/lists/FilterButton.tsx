import { copy } from "@nextrole/shared";
import type { FilterOf, FilterType, ListField, ListFilter } from "@nextrole/shared";
import { FunnelIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CommandItem } from "@/components/ui/command";
import { IconButton } from "../components/IconButton";
import { inputName } from "../components/native-input";
import { PickerSearch } from "../components/picker/PickerSearch";
import { fitMenu, PickerSurface, pickerStart } from "../components/picker/PickerSurface";
import { matchesName, PickerCommand, PickerEmpty, PickerList, pickerItem } from "../components/picker/PickerMenu";
import { dropFilter, type FilterEditorProps as FilterEditorPropsOf, filterFor, searchPast } from "./filter-editors/filter-change";
import { filterCondition, filterUiOf } from "./filter-editors/filter-ui";
import { SubViewHeader, SubViews } from "./SubViews";
import type { ListControls } from "./list-controls";

const title = copy.lists.filter.title;

interface FilterButtonProps extends ListControls {
  touch: boolean;
  disabled: boolean;
}

export function FilterButton({ touch, disabled, ...controls }: FilterButtonProps) {
  const [open, setOpen] = useState(false);
  const count = controls.state.filters.length;
  const name = count === 0 ? title : copy.lists.filter.active(title, count);
  const badge = count > 0 && (
    <span className="pointer-events-none absolute top-0 right-0 min-w-dot translate-x-1/2 -translate-y-1/2 rounded-chip bg-primary px-hairline text-center text-chip leading-(--spacing-dot) text-primary-foreground tabular-nums">
      {count}
    </span>
  );
  const trigger = touch ? (
    <IconButton label={name} tooltip={title} icon={FunnelIcon} variant="outline" size="icon" disabled={disabled} className="relative" badge={badge} />
  ) : (
    <Button variant="outline" aria-label={name} disabled={disabled} className="relative min-w-0 max-w-full">
      <FunnelIcon aria-hidden />
      <span className="truncate">{title}</span>
      {badge}
    </Button>
  );
  return (
    <PickerSurface open={open && !disabled} onOpenChange={setOpen} title={title} trigger={trigger} slot="toolbar-menu" className={fitMenu}>
      {(inSheet) => <FilterBody {...controls} touch={inSheet} />}
    </PickerSurface>
  );
}

interface FilterEditorProps {
  field: ListField;
  controls: ListControls;
  touch: boolean;
  onBack?: () => void;
  onRemoved: () => void;
}

export function FilterEditor({ field, controls, touch, onBack, onRemoved }: FilterEditorProps) {
  const { state, context, onChange } = controls;
  const filter = filterFor(state, field.key);
  const remove = filter && (
    <Button
      variant="ghost"
      className="text-muted-foreground"
      onClick={() => {
        onChange(dropFilter(field.key));
        onRemoved();
      }}
    >
      {copy.lists.filter.remove}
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

const filterBy = copy.lists.filter.filterBy;

function FilterBody({ touch, ...controls }: ListControls & { touch: boolean }) {
  const { fields, state, context } = controls;
  const filterable = fields.filter((field) => field.filter !== null);
  const [active, setActive] = useState(() => filterable[0]?.key ?? "");
  const [search, setSearch] = useState("");
  const item = pickerItem(touch);

  return (
    <SubViews
      touch={touch}
      returnTo={touch ? "[cmdk-list]" : pickerStart}
      onBack={(key) => {
        setActive(key);
        setSearch("");
      }}
      list={(open) => (
        <PickerCommand filter={matchesName} value={active} onValueChange={setActive}>
          {filterable.length > searchPast && (
            <PickerSearch value={search} onValueChange={setSearch} name={inputName("filters", "search")} label={copy.lists.searchFields} placeholder={copy.common.search} />
          )}
          <PickerList label={filterBy} touch={touch}>
            <PickerEmpty>{filterable.length === 0 ? copy.lists.filter.noFields : undefined}</PickerEmpty>
            {filterable.map((candidate) => {
              const applied = filterFor(state, candidate.key);
              return (
                <CommandItem key={candidate.key} value={candidate.key} keywords={[candidate.label]} onSelect={() => open(candidate.key)} className={item}>
                  <span className="max-w-filter-label shrink-0 truncate">{candidate.label}</span>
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
