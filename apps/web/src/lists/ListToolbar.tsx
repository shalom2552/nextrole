import { canBeBoard, count, type Noun, copy } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import type { Ref } from "react";
import { Button } from "@/components/ui/button";
import { type Action, ActionRow, Actions, type MenuEntry, MoreMenu } from "../components/Actions";
import { useBelow } from "../hooks/use-below";
import type { BoardDisplay } from "./board-columns";
import { DisplayButton } from "./DisplayButton";
import { FilterChips } from "./FilterChips";
import { FilterButton } from "./FilterButton";
import type { ListControls } from "./list-controls";
import type { ListStateHandle } from "./use-list-state";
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
  hidden?: number;
  board?: BoardDisplay | undefined;
  menu?: readonly MenuEntry[] | undefined;
  searching?: Pick<ListStateHandle, "typeSearch" | "settleSearch">;
}

export function ListToolbar({ matched, labels, loading, searchRef, views, create, fixed = false, hidden = 0, board, menu, searching, ...controls }: ListToolbarProps) {
  const phone = useBelow("md");
  const { state, onChange } = controls;
  const search = (
    <SearchField ref={searchRef} value={state.search} onChange={searching ? searching.typeSearch : (search) => onChange({ search })} onSettle={searching?.settleSearch} />
  );
  const button = { ...controls, touch: phone, disabled: loading };
  const menus = (
    <>
      <FilterButton {...button} />
      <DisplayButton {...button} fixed={fixed} switchable={phone && !fixed && canBeBoard(controls.fields)} board={board} />
    </>
  );
  const viewType = !fixed && (loading || canBeBoard(controls.fields)) && <ViewTypeSwitch {...controls} disabled={loading} />;
  const matchedText = matched !== undefined && count(matched, labels.sentence);
  const chips = <FilterChips {...controls} />;
  const countShown = !phone && !fixed;
  const countRegion = (
    <span aria-live="polite" data-shown={countShown} className={countShown ? "ml-auto whitespace-nowrap text-count text-faint" : "sr-only"}>
      {matchedText}
      {hidden > 0 && <span className="sr-only">{copy.lists.board.afterCount(hidden)}</span>}
    </span>
  );
  const hiddenText = hidden > 0 && (
    <span aria-hidden data-slot="hidden-count" className="shrink-0 whitespace-nowrap text-count text-faint">
      {copy.lists.board.hidden(hidden)}
    </span>
  );
  const newButton = create && <Actions actions={[{ ...create, icon: PlusIcon, primary: true }]} />;
  const pageMenu = menu && menu.length > 0 && <MoreMenu actions={menu} />;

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
          {pageMenu}
        </ActionRow>
        {chips}
        {(views?.actions || hiddenText) && (
          <div data-action-row="" className="flex min-h-control-sm items-center gap-buttons">
            {views?.actions}
            {hiddenText && <div className="ml-auto">{hiddenText}</div>}
          </div>
        )}
        {countRegion}
      </div>
    );
  }

  return (
    <div data-slot="list-toolbar" className="flex flex-col gap-list-toolbar-rows py-list-toolbar-y">
      {!fixed && (
        <ActionRow>
          {views?.tabs}
          {views?.actions}
          {newButton && <div className="ml-auto shrink-0">{newButton}</div>}
        </ActionRow>
      )}
      <ActionRow>
        <div className="w-list-search min-w-0">{search}</div>
        {menus}
        {countRegion}
        {!fixed && hiddenText}
        {viewType}
        {fixed && (
          <div className="ml-auto flex shrink-0 items-center gap-buttons">
            {newButton}
            {pageMenu}
          </div>
        )}
      </ActionRow>
      {fixed ? (
        <div className="flex items-center gap-buttons has-[>:empty:only-child]:hidden">
          {chips}
          {(views?.actions || hiddenText) && (
            <div className="ml-auto flex shrink-0 items-center gap-buttons">
              {views?.actions}
              {hiddenText}
            </div>
          )}
        </div>
      ) : (
        chips
      )}
    </div>
  );
}
