import { SlidersHorizontalIcon } from "lucide-react";
import { type ComponentType, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { IconButton } from "../components/IconButton";
import { MenuRule } from "../components/picker/PickerMenu";
import { PickerSurface } from "../components/picker/PickerSurface";
import { PickerTrigger } from "../components/picker/PickerTrigger";
import { ColumnsSection, columnsChanged } from "./ColumnsSection";
import { GroupPicker, groupChanged, groupLabel, noGrouping } from "./GroupPicker";
import type { ListControls, PanelPickerProps } from "./list-controls";
import { SortDirection, SortPicker, sortChanged, sortLabel } from "./SortPicker";
import { SubViewHeader, SubViews, subViewRow } from "./SubViews";

interface DisplayProps extends ListControls {
  touch: boolean;
  disabled: boolean;
}

const changes = [sortChanged, groupChanged, columnsChanged];

// Sort, Group and Columns in one panel behind one button, so the toolbar keeps to search, Filter and Display at every
// width: a popover on a desktop, a sheet on a phone.
export function DisplayButton({ touch, disabled, ...controls }: DisplayProps) {
  const [open, setOpen] = useState(false);
  // The panel's choices are not shown on the button, so its name says what differs from the list's default, and a
  // dot that something does.
  const changed = disabled ? [] : changes.flatMap((change) => change(controls.state, controls.fields) ?? []);
  const name = ["Display", ...changed].join(", ");
  const cue = changed.length > 0 && (
    <span data-slot="display-cue" className={cn("size-cue shrink-0 rounded-chip bg-primary-ink", touch && "absolute top-cue-inset right-cue-inset")} />
  );

  const trigger = touch ? (
    <IconButton
      label={name}
      tooltip="Display"
      icon={SlidersHorizontalIcon}
      variant="outline"
      size="icon"
      disabled={disabled}
      className="relative size-input"
      badge={cue}
    />
  ) : (
    <Button variant="outline" aria-label={name} disabled={disabled} className="h-input!">
      <SlidersHorizontalIcon aria-hidden />
      Display
      {cue}
    </Button>
  );

  // On a desktop opening focuses the popover itself (the panel has no search or list for `PickerSurface` to start on),
  // so Tab walks it from the top. As wide as the Filter menu beside it.
  return (
    <PickerSurface open={open && !disabled} onOpenChange={setOpen} title="Display" slot="toolbar-menu" className="w-filter-menu" trigger={trigger}>
      {(inSheet) =>
        inSheet ? (
          // Not a flex box, so nothing in it shrinks to scroll on its own: the sheet scrolls the panel as one.
          <div>
            <DisplayPanel {...controls} touch />
          </div>
        ) : (
          <DisplayPanel {...controls} touch={false} />
        )
      }
    </PickerSurface>
  );
}

type DisplayPicker = "sort" | "group";

const pickers: Record<DisplayPicker, { title: string; Picker: ComponentType<PanelPickerProps> }> = {
  sort: { title: "Sort", Picker: SortPicker },
  group: { title: "Group", Picker: GroupPicker },
};

// A box opens its picker in place of the panel, with Back, as the Filter menu opens a field: one way at every width,
// and no popover over a popover. Its labels are drawn for the eye; each box's name carries its own.
function DisplayPanel({ touch, ...controls }: ListControls & { touch: boolean }) {
  const { state, fields } = controls;
  const sort = sortLabel(state, fields);
  const group = groupLabel(state, fields);
  const label = "pl-picker-item-x text-field-label text-faint";
  // A finger tall on a phone, as the sheet's menu rows are.
  const tall = touch && "h-button-hit";

  return (
    <SubViews<DisplayPicker>
      touch={touch}
      // A popover that changed size under the pointer as a picker opens would move what the user was about to press.
      holdHeight={!touch}
      list={(open) => {
        const box = (id: DisplayPicker) => ({ ...subViewRow(id), onClick: () => open(id) });
        return (
          <>
            <div className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-picker-x gap-y-buttons">
              <span aria-hidden className={label}>
                Sort
              </span>
              <PickerTrigger {...box("sort")} aria-label={sort === undefined ? "Sort" : `Sort by ${sort}`} text={sort} placeholder="" className={tall || undefined} />
              <SortDirection {...controls} className={touch ? "size-button-hit" : undefined} />
              <span aria-hidden className={label}>
                Group
              </span>
              <PickerTrigger
                {...box("group")}
                aria-label={group === undefined ? noGrouping : `Group by ${group}`}
                text={group ?? noGrouping}
                placeholder={noGrouping}
                className={cn("col-span-2", tall)}
              />
            </div>
            <MenuRule />
            <ColumnsSection {...controls} touch={touch} />
          </>
        );
      }}
    >
      {(id, back) => {
        const { title, Picker } = pickers[id];
        return (
          <>
            <SubViewHeader title={title} onBack={back} />
            <Picker {...controls} touch={touch} close={back} />
          </>
        );
      }}
    </SubViews>
  );
}
