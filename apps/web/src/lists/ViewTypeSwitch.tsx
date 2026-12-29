import { canBeBoard, canBeCalendar, copy, type ListField, type ViewTypeId, viewTypeIds } from "@nextrole/shared";
import { CalendarDaysIcon, KanbanSquareIcon, type LucideIcon, Table2Icon } from "lucide-react";
import { SegmentedControl } from "../components/SegmentedControl";
import type { ListControls } from "./list-controls";

export const viewTypeIcons: Record<ViewTypeId, LucideIcon> = { table: Table2Icon, kanban: KanbanSquareIcon, calendar: CalendarDaysIcon };

export function availableViewTypes(fields: readonly ListField[]): readonly ViewTypeId[] {
  return viewTypeIds.filter((id) => id === "table" || (id === "kanban" && canBeBoard(fields)) || (id === "calendar" && canBeCalendar(fields)));
}

interface ViewTypeSwitchProps extends Pick<ListControls, "state" | "onChange"> {
  types: readonly ViewTypeId[];
  disabled: boolean;
  text?: boolean;
}

export function ViewTypeSwitch({ types, state, onChange, disabled, text = false }: ViewTypeSwitchProps) {
  const options = types.map((id) => ({ value: id, label: copy.lists.viewType[id], ...(text ? {} : { icon: viewTypeIcons[id] }) }));
  return (
    <SegmentedControl
      label={copy.lists.viewType.label}
      options={options}
      value={state.viewType}
      disabled={disabled}
      onChange={(viewType) => onChange({ viewType })}
      className={text ? "flex w-full *:flex-auto" : "shrink-0"}
    />
  );
}
