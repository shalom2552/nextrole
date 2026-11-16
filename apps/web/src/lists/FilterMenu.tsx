import type { FilterOf, FilterType, ListField, ListFilter } from "@jobtracker/shared";
import { FunnelIcon } from "lucide-react";
import { type ReactElement, useState } from "react";
import { Button } from "@/components/ui/button";
import { CommandItem } from "@/components/ui/command";
import { IconButton } from "../components/IconButton";
import { inputName } from "../components/native-input";
import { PickerSearch } from "../components/picker/PickerSearch";
import { PickerSurface, pickerStart } from "../components/picker/PickerSurface";
import { matchesName, PickerCommand, PickerEmpty, PickerList, pickerItem } from "../components/picker/PickerMenu";
import { dropFilter, type FilterEditorProps as FilterEditorPropsOf, filterFor, searchPast } from "./filter-editors/filter-change";
import { filterCondition, filterUiOf } from "./filter-editors/filter-ui";
import { SubViewHeader, SubViews } from "./SubViews";
import type { ListControls } from "./list-controls";

const title = "Filter";

interface FilterMenuProps extends ListControls {
  trigger: ReactElement;
  disabled?: boolean;
  align?: "start" | "end";
}

// The filterable fields in a popover on a desktop, a sheet on a phone, opened by the toolbar's Filter button or the
// chips' Add filter.
export function FilterMenu({ trigger, disabled = false, align, ...controls }: FilterMenuProps) {
  const [open, setOpen] = useState(false);
  return (
    <PickerSurface open={open && !disabled} onOpenChange={setOpen} title={title} trigger={trigger} slot="toolbar-menu" className="w-filter-menu" align={align}>
      {(inSheet) => <FilterBody {...controls} touch={inSheet} />}
    </PickerSurface>
  );
}

interface FilterButtonProps extends ListControls {
  touch: boolean;
  disabled: boolean;
}

export function FilterButton({ touch, disabled, ...controls }: FilterButtonProps) {
  const count = controls.state.filters.length;
  // Holds the visible text, so a voice command naming what shows still finds the button.
  const name = count === 0 ? title : `${title}, ${count} active`;
  // The same badge at every width. Part of the one button, so focus stays on it as the count comes and goes.
  const badge = count > 0 && <span className="flex h-chip shrink-0 items-center rounded-chip bg-primary-tint px-chip-x text-chip text-primary-ink">{count}</span>;
  const trigger = touch ? (
    <IconButton
      label={name}
      tooltip={title}
      icon={FunnelIcon}
      variant="outline"
      size={badge ? "default" : "icon"}
      disabled={disabled}
      // A default-size button's height is set unlayered in `index.css`; this one stays as tall as the icon buttons beside it.
      className={badge ? "h-input!" : "size-input"}
      badge={badge}
    />
  ) : (
    // As tall as the search box beside it; a default-size button's height is set unlayered in `index.css`.
    <Button variant="outline" aria-label={name} disabled={disabled} className="h-input! min-w-0 max-w-full">
      <FunnelIcon aria-hidden />
      <span className="truncate">{title}</span>
      {badge}
    </Button>
  );
  // Its popover keeps inside the toolbar's right edge, clear of Reset and Save below.
  return <FilterMenu {...controls} trigger={trigger} disabled={disabled} align="end" />;
}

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
