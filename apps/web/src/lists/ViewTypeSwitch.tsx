import { copy, type ViewTypeId, viewTypeIds } from "@nextrole/shared";
import { Columns3Icon, type LucideIcon, Table2Icon } from "lucide-react";
import { SegmentedControl } from "../components/SegmentedControl";
import { boardGroup } from "./GroupPicker";
import type { ListControls } from "./list-controls";

const icons: Record<ViewTypeId, LucideIcon> = { table: Table2Icon, kanban: Columns3Icon };

const options = viewTypeIds.map((id) => ({ value: id, label: copy.lists.viewType[id], icon: icons[id] }));

export interface ViewTypeSwitchProps extends ListControls {
  disabled: boolean;
}

export function ViewTypeSwitch({ fields, state, onChange, disabled }: ViewTypeSwitchProps) {
  return (
    <SegmentedControl
      label={copy.lists.viewType.label}
      options={options}
      value={state.viewType}
      disabled={disabled}
      onChange={(viewType) => onChange((current) => (viewType === "kanban" ? { viewType, group: boardGroup(fields, current.group) } : { viewType }))}
      className="shrink-0"
    />
  );
}
