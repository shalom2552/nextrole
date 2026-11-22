import { copy, type ListState } from "@nextrole/shared";
import { SlidersHorizontalIcon } from "lucide-react";
import { type ComponentType, useState } from "react";
import { Button } from "@/components/ui/button";
import { IconButton } from "../components/IconButton";
import { MenuRule } from "../components/picker/PickerMenu";
import { PickerSurface } from "../components/picker/PickerSurface";
import { PickerTrigger } from "../components/picker/PickerTrigger";
import { ColumnsSection, columnsChanged } from "./ColumnsSection";
import { GroupPicker, groupChanged, groupLabel } from "./GroupPicker";
import type { ListControls, PanelPickerProps } from "./list-controls";
import { SortDirection, SortPicker, sortChanged, sortLabel } from "./SortPicker";
import { SubViewHeader, SubViews, subViewRow } from "./SubViews";
import { ViewTypeSwitch } from "./ViewTypeSwitch";

interface DisplayProps extends ListControls {
  touch: boolean;
  disabled: boolean;
  fixed?: boolean;
  switchable?: boolean;
}

const kanbanChanged = ({ viewType }: ListState) => (viewType === "kanban" ? copy.lists.display.kanbanChanged : null);

export function DisplayButton({ touch, disabled, fixed = false, switchable = false, ...controls }: DisplayProps) {
  const [open, setOpen] = useState(false);
  const changes = [
    ...(switchable ? [kanbanChanged] : []),
    sortChanged,
    ...(fixed ? [] : [groupChanged]),
    ...(controls.state.viewType === "kanban" ? [] : [columnsChanged]),
  ];
  const changed = disabled ? [] : changes.flatMap((change) => change(controls.state, controls.fields) ?? []);
  const name = copy.lists.display.name(changed);
  const cue = changed.length > 0 && <span data-slot="display-cue" className="pointer-events-none absolute top-cue-inset right-cue-inset size-cue rounded-chip bg-primary-ink" />;

  const trigger = touch ? (
    <IconButton label={name} tooltip={copy.lists.display.tooltip} icon={SlidersHorizontalIcon} variant="outline" size="icon" disabled={disabled} className="relative" badge={cue} />
  ) : (
    <Button variant="outline" aria-label={name} disabled={disabled} className="relative">
      <SlidersHorizontalIcon aria-hidden />
      {copy.lists.display.title}
      {cue}
    </Button>
  );

  return (
    <PickerSurface open={open && !disabled} onOpenChange={setOpen} title={copy.lists.display.title} slot="toolbar-menu" className="w-filter-menu" trigger={trigger}>
      {(inSheet) =>
        inSheet ? (
          <div>
            <DisplayPanel {...controls} fixed={fixed} switchable={switchable} touch />
          </div>
        ) : (
          <DisplayPanel {...controls} fixed={fixed} switchable={switchable} touch={false} />
        )
      }
    </PickerSurface>
  );
}

type DisplayPicker = "sort" | "group";

const pickers: Record<DisplayPicker, { title: string; Picker: ComponentType<PanelPickerProps> }> = {
  sort: { title: copy.lists.display.sort, Picker: SortPicker },
  group: { title: copy.lists.display.group, Picker: GroupPicker },
};

function DisplayPanel({ touch, fixed, switchable, ...controls }: ListControls & { touch: boolean; fixed: boolean; switchable: boolean }) {
  const { state, fields } = controls;
  const sort = sortLabel(state, fields);
  const group = groupLabel(state, fields);
  const label = "text-field-label text-faint";

  return (
    <SubViews<DisplayPicker>
      touch={touch}
      holdHeight={!touch}
      list={(open) => {
        const box = (id: DisplayPicker) => ({ ...subViewRow(id), onClick: () => open(id) });
        return (
          <>
            <div className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-picker-x gap-y-buttons px-picker-item-x">
              {switchable && (
                <div className="col-span-3">
                  <ViewTypeSwitch state={state} onChange={controls.onChange} disabled={false} text />
                </div>
              )}
              <span aria-hidden className={label}>
                {copy.lists.display.sort}
              </span>
              <PickerTrigger {...box("sort")} aria-label={sort === undefined ? copy.lists.display.sort : copy.lists.display.sortedBy(sort)} text={sort} placeholder="" />
              <SortDirection {...controls} />
              {!fixed && (
                <>
                  <span aria-hidden className={label}>
                    {copy.lists.display.group}
                  </span>
                  <PickerTrigger
                    {...box("group")}
                    aria-label={group === undefined ? copy.lists.display.noGrouping : copy.lists.display.groupedBy(group)}
                    text={group ?? copy.lists.display.noGrouping}
                    placeholder={copy.lists.display.noGrouping}
                    className="col-span-2"
                  />
                </>
              )}
            </div>
            {state.viewType !== "kanban" && (
              <>
                <MenuRule />
                <ColumnsSection {...controls} touch={touch} />
              </>
            )}
          </>
        );
      }}
    >
      {(id, back) => {
        const { title, Picker } = pickers[id];
        return (
          <>
            <SubViewHeader title={title} onBack={back} sheet={touch} />
            <Picker {...controls} touch={touch} close={back} />
          </>
        );
      }}
    </SubViews>
  );
}
