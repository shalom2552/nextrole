import { count, type Noun, copy } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import type { Ref } from "react";
import { Button } from "@/components/ui/button";
import { type Action, ActionRow, Actions } from "../components/Actions";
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
  labels: Noun;
  // Search works while the list loads; the menus wait for its fields.
  loading: boolean;
  searchRef?: Ref<HTMLTextAreaElement>;
  views?: ViewTabsParts;
  // Left out while the list has no records: its empty state holds the one New.
  create?: Pick<Extract<Action, { to: string }>, "label" | "to">;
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
  const matchedText = matched !== undefined && count(matched, labels.sentence);
  // Mounted at every width: the chips must stay mounted to move focus on as the last one leaves.
  const chips = <FilterChips {...controls} />;

  if (phone) {
    return (
      <div data-slot="list-toolbar" className="flex flex-col gap-list-toolbar-rows pt-list-toolbar-y pb-list-toolbar-rows">
        {views?.tabs}
        <ActionRow>
          <div className="min-w-0 flex-1">{search}</div>
          {menus}
          {create && (
            // The word shows where the search keeps room to type beside it; below that the plus stands alone, named.
            <Button asChild aria-label={create.label} className="w-control shrink-0 px-0 min-[25rem]:w-auto min-[25rem]:px-button-x">
              <Link to={create.to}>
                <PlusIcon />
                <span className="hidden min-[25rem]:inline">{copy.lists.toolbar.new}</span>
              </Link>
            </Button>
          )}
        </ActionRow>
        {chips}
        {/* The count at the right, as the design's phone list and the desktop toolbar have it. As tall as Reset and Save
            at all times, so the rows below do not jump as they come with the first change; a row gap under it keeps
            Save's border off the rule. */}
        <div data-action-row="" className="flex min-h-control-sm items-center gap-buttons">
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
      <ActionRow>
        {views?.tabs}
        {views?.actions}
        {create && <Actions actions={[{ ...create, icon: PlusIcon, primary: true }]} className="ml-auto" />}
      </ActionRow>
      <ActionRow>
        <div className="w-list-search">{search}</div>
        {menus}
        <span aria-live="polite" className="ml-auto text-count text-faint">
          {matchedText}
        </span>
      </ActionRow>
      {chips}
    </div>
  );
}
