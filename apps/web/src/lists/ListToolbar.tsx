import type { EntityLabels } from "@jobtracker/shared";
import type { Ref } from "react";
import { useBelow } from "../hooks/use-below";
import { SearchField } from "./SearchField";
import { sortMenu } from "./SortMenu";
import { DisplayButton, type ListControls, type ToolbarMenu, ToolbarMenuButton } from "./ToolbarMenu";

export interface ListToolbarProps extends ListControls {
  // Records shown after search and filters; undefined until they load, so a failed load never reads as 0.
  matched: number | undefined;
  labels: EntityLabels;
  // Search works while the list loads; the menus wait for its fields.
  loading: boolean;
  searchRef?: Ref<HTMLTextAreaElement>;
}

// In toolbar order; a later menu (Filter, Group, Columns) joins here.
const menus: readonly ToolbarMenu[] = [sortMenu];

export function ListToolbar({ matched, labels, loading, searchRef, ...controls }: ListToolbarProps) {
  const phone = useBelow("md");
  const { state, onChange } = controls;
  const search = <SearchField ref={searchRef} value={state.search} onChange={(search) => onChange({ search })} />;
  const count = (
    <span aria-live="polite" className="min-h-lh shrink-0 text-count text-faint">
      {matched !== undefined && `${matched} ${(matched === 1 ? labels.singular : labels.plural).toLowerCase()}`}
    </span>
  );

  if (phone) {
    return (
      <div className="flex flex-col gap-rows py-list-toolbar-y">
        <div className="flex items-center gap-buttons">
          <div className="min-w-0 flex-1">{search}</div>
          {menus
            .filter((menu) => !menu.display)
            .map((menu) => (
              <ToolbarMenuButton key={menu.id} menu={menu} touch disabled={loading} {...controls} />
            ))}
          <DisplayButton menus={menus.filter((menu) => menu.display)} disabled={loading} {...controls} />
        </div>
        <div className="flex items-center justify-end">{count}</div>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-buttons py-list-toolbar-y">
      <div className="w-list-search max-w-full">{search}</div>
      {menus.map((menu) => (
        <ToolbarMenuButton key={menu.id} menu={menu} touch={false} disabled={loading} {...controls} />
      ))}
      <div className="ml-auto">{count}</div>
    </div>
  );
}
