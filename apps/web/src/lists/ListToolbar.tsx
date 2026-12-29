import { count, type Noun, copy, type ViewTypeId } from "@nextrole/shared";
import { type MenuEntry, MoreMenu } from "../components/Actions";
import { useBelow } from "../hooks/use-below";
import type { BoardDisplay } from "./board-columns";
import { DisplayButton } from "./DisplayButton";
import { FilterChips } from "./FilterChips";
import { FilterButton } from "./FilterButton";
import type { ListControls } from "./list-controls";
import { type ToolbarSearch, ToolbarShell, type ToolbarShellProps } from "./ToolbarShell";
import type { ViewTabsParts } from "./ViewTabs";
import { ViewTypeSwitch } from "./ViewTypeSwitch";

export interface ListToolbarProps extends ListControls, Pick<ToolbarShellProps, "create"> {
  searching: ToolbarSearch["searching"];
  searchRef?: ToolbarSearch["ref"];
  matched: number | undefined;
  labels: Noun;
  viewTypes: readonly ViewTypeId[];
  loading: boolean;
  views?: ViewTabsParts;
  fixed?: boolean;
  hidden?: number;
  undated?: number;
  board?: BoardDisplay | undefined;
  menu?: readonly MenuEntry[] | undefined;
  archived?: number;
  onSelect?: (() => void) | undefined;
}

export function ListToolbar({
  matched,
  labels,
  viewTypes,
  loading,
  searchRef,
  views,
  create,
  fixed = false,
  hidden = 0,
  undated = 0,
  board,
  menu,
  archived = 0,
  searching,
  onSelect,
  ...controls
}: ListToolbarProps) {
  const phone = useBelow("md");
  const compact = useBelow("lg");
  const narrow = useBelow("sm");
  const canSwitch = viewTypes.length > 1;
  const button = { ...controls, touch: phone, disabled: loading };
  const menus = (
    <>
      <FilterButton {...button} />
      <DisplayButton
        {...button}
        fixed={fixed}
        switchable={phone && !fixed && canSwitch}
        board={board}
        select={onSelect && controls.state.viewType === "table" ? { label: copy.lists.bulk.select(labels.title.many), onSelect } : undefined}
      />
    </>
  );
  const viewType = !fixed && canSwitch && <ViewTypeSwitch types={viewTypes} state={controls.state} onChange={controls.onChange} disabled={loading} />;
  const matchedText = matched !== undefined && count(matched, labels.sentence);
  const chips = <FilterChips {...controls} archived={archived} />;
  const countShown = !phone && !fixed;
  const countRegion = (
    <span aria-live="polite" data-shown={countShown} className={countShown ? "whitespace-nowrap text-count text-faint" : "sr-only"}>
      {matchedText}
      {hidden > 0 && <span className="sr-only">{copy.lists.board.afterCount(hidden)}</span>}
      {undated > 0 && <span className="sr-only">{copy.lists.display.afterUndated(undated)}</span>}
    </span>
  );
  const secondaryCount = hidden > 0 ? copy.lists.board.hidden(hidden) : undated > 0 ? copy.lists.display.undated(undated) : null;
  const hiddenText = secondaryCount !== null && !narrow && (
    <span aria-hidden data-slot="hidden-count" className="shrink-0 whitespace-nowrap text-count text-faint">
      {secondaryCount}
    </span>
  );
  const pageMenu = menu && menu.length > 0 && <MoreMenu actions={menu} />;
  const shell = { phone, search: { value: controls.state.search, searching, ref: searchRef }, create };

  if (phone) {
    return (
      <ToolbarShell
        {...shell}
        above={views?.tabs && <div className="min-w-0">{views.tabs}</div>}
        tools={menus}
        after={pageMenu}
        below={
          <>
            {chips}
            {(views?.actions || hiddenText) && (
              <div data-action-row="" className="flex min-h-control-sm items-center gap-buttons">
                {views?.actions}
                {hiddenText && <div className="ms-auto">{hiddenText}</div>}
              </div>
            )}
            {countRegion}
          </>
        }
      />
    );
  }

  return (
    <ToolbarShell
      {...shell}
      above={
        fixed ? undefined : (
          <>
            {views?.tabs}
            {views?.actions}
          </>
        )
      }
      tools={
        <>
          {menus}
          {fixed && (
            <>
              {countRegion}
              {hiddenText}
              {views?.actions}
            </>
          )}
        </>
      }
      aside={
        !fixed && (
          <>
            {countRegion}
            {!compact && hiddenText}
            {viewType}
          </>
        )
      }
      after={fixed ? pageMenu : undefined}
      below={
        <>
          {chips}
          {compact && !fixed && hiddenText && <div className="flex justify-end">{hiddenText}</div>}
        </>
      }
    />
  );
}
