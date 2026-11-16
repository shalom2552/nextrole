import type { EntityLabels } from "@jobtracker/shared";
import type { ReactNode, Ref } from "react";
import { useBelow } from "../hooks/use-below";
import { columnsMenu } from "./ColumnsMenu";
import { FilterChips } from "./FilterChips";
import { filterMenu } from "./FilterMenu";
import { groupMenu } from "./GroupMenu";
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
  views?: ReactNode;
}

// In toolbar order.
const menus: readonly ToolbarMenu[] = [filterMenu, sortMenu, groupMenu, columnsMenu];

export function ListToolbar({ matched, labels, loading, searchRef, views, ...controls }: ListToolbarProps) {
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
        {views}
        <div className="flex items-center gap-buttons">
          <div className="min-w-0 flex-1">{search}</div>
          {menus
            .filter((menu) => !menu.display)
            .map((menu) => (
              <ToolbarMenuButton key={menu.id} menu={menu} touch disabled={loading} {...controls} />
            ))}
          <DisplayButton menus={menus.filter((menu) => menu.display)} disabled={loading} {...controls} />
        </div>
        <div className="flex items-center gap-buttons">
          <div className="min-w-0 flex-1">
            <FilterChips {...controls} />
          </div>
          {count}
        </div>
      </div>
    );
  }

  // The chips get a row of their own, so the controls never shift as filters come and go.
  return (
    <div className="flex flex-col gap-rows py-list-toolbar-y">
      {views}
      <div className="flex flex-wrap items-center gap-buttons">
        <div className="w-list-search max-w-full">{search}</div>
        {menus.map((menu) => (
          <ToolbarMenuButton key={menu.id} menu={menu} touch={false} disabled={loading} {...controls} />
        ))}
        <div className="ml-auto">{count}</div>
      </div>
      <FilterChips {...controls} />
    </div>
  );
}
