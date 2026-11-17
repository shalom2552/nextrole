import { countText, type EntityLabels } from "@nextrole/shared";
import { PlusIcon } from "lucide-react";
import type { Ref } from "react";
import { type Action, Actions } from "../components/Actions";
import { IconButton } from "../components/IconButton";
import { useBelow } from "../hooks/use-below";
import { DisplayButton } from "./DisplayButton";
import { FilterChips } from "./FilterChips";
import { FilterButton } from "./FilterButton";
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
  create: Pick<Extract<Action, { to: string }>, "label" | "to">;
}

export function ListToolbar({ matched, labels, loading, searchRef, views, create, ...controls }: ListToolbarProps) {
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
  const matchedText = matched !== undefined && countText(matched, labels);
  // Mounted at every width: the chips must stay mounted to move focus on as the last one leaves.
  const chips = <FilterChips {...controls} />;

  if (phone) {
    return (
      <div data-slot="list-toolbar" className="flex flex-col gap-rows py-list-toolbar-y">
        {views?.tabs}
        <div className="flex items-center gap-buttons">
          <div className="min-w-0 flex-1">{search}</div>
          {menus}
          <IconButton label={create.label} icon={PlusIcon} to={create.to} variant="default" tone="default" size="icon" className="size-input" />
        </div>
        {chips}
        {/* The count at the right, as the design's phone list and the desktop toolbar have it. */}
        <div className="flex items-center gap-buttons">
          {views?.actions}
          <span aria-live="polite" className="ml-auto min-h-lh text-count text-faint">
            {matchedText}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div data-slot="list-toolbar" className="flex flex-col gap-list-toolbar-rows py-list-toolbar-y">
      <div className="flex items-center gap-buttons">
        {views?.tabs}
        {views?.actions}
        <Actions actions={[{ ...create, icon: PlusIcon, primary: true }]} className="ml-auto md:[&_a]:h-input!" />
      </div>
      <div className="flex items-center gap-buttons">
        <div className="w-list-search">{search}</div>
        {menus}
        <span aria-live="polite" className="ml-auto text-count text-faint">
          {matchedText}
        </span>
      </div>
      {chips}
    </div>
  );
}
