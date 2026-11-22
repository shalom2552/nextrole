import { copy, type ViewTypeId, viewTypeIds } from "@nextrole/shared";
import { Columns3Icon, type LucideIcon, Table2Icon } from "lucide-react";
import { SegmentedControl } from "../components/SegmentedControl";
import type { ListControls } from "./list-controls";

const icons: Record<ViewTypeId, LucideIcon> = { table: Table2Icon, kanban: Columns3Icon };

const options = viewTypeIds.map((id) => ({ value: id, label: copy.lists.viewType[id], icon: icons[id] }));

const textOptions = viewTypeIds.map((id) => ({ value: id, label: copy.lists.viewType[id] }));

export interface ViewTypeSwitchProps extends Pick<ListControls, "state" | "onChange"> {
  disabled: boolean;
  text?: boolean;
}

export function ViewTypeSwitch({ state, onChange, disabled, text = false }: ViewTypeSwitchProps) {
  return (
    <SegmentedControl
      label={copy.lists.viewType.label}
      options={text ? textOptions : options}
      value={state.viewType}
      disabled={disabled}
      onChange={(viewType) => onChange({ viewType })}
      className={text ? "flex w-full *:flex-auto" : "shrink-0"}
    />
  );
}
