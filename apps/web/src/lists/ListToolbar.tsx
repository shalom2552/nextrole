import { canBeBoard, count, type Noun, copy } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import type { Ref } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { type Action, ActionRow, Actions } from "../components/Actions";
import { useBelow } from "../hooks/use-below";
import { DisplayButton } from "./DisplayButton";
import { FilterChips } from "./FilterChips";
import { FilterButton } from "./FilterButton";
import type { ListControls } from "./list-controls";
import { SearchField } from "./SearchField";
import type { ViewTabsParts } from "./ViewTabs";
import { ViewTypeSwitch } from "./ViewTypeSwitch";

export interface ListToolbarProps extends ListControls {
  matched: number | undefined;
  labels: Noun;
  loading: boolean;
  searchRef?: Ref<HTMLTextAreaElement>;
  views?: ViewTabsParts;
  create?: Pick<Extract<Action, { to: string }>, "label" | "to">;
  fixed?: boolean;
}

export function ListToolbar({ matched, labels, loading, searchRef, views, create, fixed = false, ...controls }: ListToolbarProps) {
  const phone = useBelow("md");
  const { state, onChange } = controls;
  const search = <SearchField ref={searchRef} value={state.search} onChange={(search) => onChange({ search })} />;
  const button = { ...controls, touch: phone, disabled: loading };
  const menus = (
    <>
      <FilterButton {...button} />
      <DisplayButton {...button} fixed={fixed} switchable={phone && !fixed && canBeBoard(controls.fields)} />
    </>
  );
  const viewType = !fixed && (loading || canBeBoard(controls.fields)) && <ViewTypeSwitch {...controls} disabled={loading} />;
  const matchedText = matched !== undefined && count(matched, labels.sentence);
  const chips = <FilterChips {...controls} />;
  const counted = "whitespace-nowrap text-count text-faint";
  const newButton = create && <Actions actions={[{ ...create, icon: PlusIcon, primary: true }]} />;

  if (phone) {
    return (
      <div data-slot="list-toolbar" className="flex flex-col gap-list-toolbar-rows pt-list-toolbar-y pb-list-toolbar-rows">
        {views?.tabs && <div className="min-w-0">{views.tabs}</div>}
        <ActionRow>
          <div className="min-w-0 flex-1">{search}</div>
          {menus}
          {create && (
            <Button asChild aria-label={create.label} className="w-control shrink-0 px-0 min-[25rem]:w-auto min-[25rem]:px-button-x">
              <Link to={create.to}>
                <PlusIcon />
                <span className="hidden min-[25rem]:inline">{copy.lists.toolbar.new}</span>
              </Link>
            </Button>
          )}
        </ActionRow>
        {chips}
        <div data-action-row="" className="flex min-h-control-sm items-center gap-buttons">
          {views?.actions}
          <span aria-live="polite" className={cn("ml-auto min-h-lh", counted)}>
            {matchedText}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div data-slot="list-toolbar" className="flex flex-col gap-list-toolbar-rows py-list-toolbar-y">
      {!fixed && (
        <ActionRow>
          {views?.tabs}
          {views?.actions}
          <div className="ml-auto flex shrink-0 items-center gap-buttons">
            {viewType}
            {newButton}
          </div>
        </ActionRow>
      )}
      <ActionRow>
        <div className="w-list-search min-w-0">{search}</div>
        {menus}
        <span aria-live="polite" className={cn("ml-auto", counted)}>
          {matchedText}
        </span>
        {fixed && newButton}
      </ActionRow>
      {fixed ? (
        <div className="flex items-center gap-buttons has-[>:empty:only-child]:hidden">
          {chips}
          {views?.actions && <div className="ml-auto shrink-0">{views.actions}</div>}
        </div>
      ) : (
        chips
      )}
    </div>
  );
}
