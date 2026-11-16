import type { EntityLabels } from "@jobtracker/shared";
import type { Ref } from "react";
import { cn } from "@/lib/utils";
import { useBelow } from "../hooks/use-below";
import { DisplayButton } from "./DisplayButton";
import { FilterChips } from "./FilterChips";
import { FilterButton } from "./FilterMenu";
import type { ListControls } from "./list-controls";
import { SearchField } from "./SearchField";
import type { ViewTabsParts } from "./ViewTabs";

export interface ListToolbarProps extends ListControls {
  // Records shown after search and filters; undefined until they load, so a failed load never reads as 0.
  matched: number | undefined;
  labels: EntityLabels;
  // Search works while the list loads; the menus wait for its fields.
  loading: boolean;
  searchRef?: Ref<HTMLTextAreaElement>;
  views?: ViewTabsParts;
}

export function ListToolbar({ matched, labels, loading, searchRef, views, ...controls }: ListToolbarProps) {
  const phone = useBelow("md");
  const { state, onChange } = controls;
  const search = <SearchField ref={searchRef} value={state.search} onChange={(search) => onChange({ search })} />;
  const button = { ...controls, touch: phone, disabled: loading };
  const menus = (
    <>
      <FilterButton {...button} />
      <DisplayButton {...button} />
    </>
  );
  // Two rows on a phone leave no room to show it; screen readers still hear it change.
  const count = (
    <span aria-live="polite" className={cn("min-h-lh shrink-0 text-count text-faint", phone && "sr-only")}>
      {matched !== undefined && `${matched} ${(matched === 1 ? labels.singular : labels.plural).toLowerCase()}`}
    </span>
  );
  // Shown by CSS, not mounted on demand: the chips must stay mounted to move focus on as the last one leaves, and a chip
  // whose editor is open stays after its filter is gone. On a phone the chips get the whole row, Reset and Save the one
  // below.
  const second = (
    <div className="hidden items-center gap-buttons has-data-filtered:flex has-data-[slot=view-actions]:flex max-md:flex-col max-md:items-stretch max-md:gap-rows">
      <div className="min-w-0 flex-1">
        <FilterChips {...controls} />
      </div>
      {views?.actions && (
        <div data-slot="view-actions" className="ml-auto shrink-0">
          {views.actions}
        </div>
      )}
    </div>
  );

  if (phone) {
    return (
      <div className="flex flex-col gap-rows py-list-toolbar-y">
        {views?.tabs}
        <div className="flex items-center gap-buttons">
          <div className="min-w-0 flex-1">{search}</div>
          {menus}
          {count}
        </div>
        {second}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-list-toolbar-rows py-list-toolbar-y">
      <div className="flex items-center gap-buttons">
        <div className="min-w-0 flex-1">{views?.tabs}</div>
        <div className="flex shrink-0 items-center gap-buttons">
          <div className="w-list-search">{search}</div>
          {menus}
          {count}
        </div>
      </div>
      {second}
    </div>
  );
}
