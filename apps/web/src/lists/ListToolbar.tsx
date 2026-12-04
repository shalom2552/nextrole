import { canBeBoard, count, type Noun, copy } from "@nextrole/shared";
import { ArchiveIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { type MenuEntry, MoreMenu } from "../components/Actions";
import { useBelow } from "../hooks/use-below";
import type { BoardDisplay } from "./board-columns";
import { DisplayButton } from "./DisplayButton";
import { FilterChips } from "./FilterChips";
import { FilterButton } from "./FilterButton";
import type { ListControls } from "./list-controls";
import { ToolbarShell, type ToolbarShellProps } from "./ToolbarShell";
import type { ViewTabsParts } from "./ViewTabs";
import { ViewTypeSwitch } from "./ViewTypeSwitch";

export interface ListToolbarProps extends ListControls, Pick<ToolbarShellProps, "searching" | "searchRef" | "create"> {
  matched: number | undefined;
  labels: Noun;
  loading: boolean;
  views?: ViewTabsParts;
  fixed?: boolean;
  hidden?: number;
  board?: BoardDisplay | undefined;
  menu?: readonly MenuEntry[] | undefined;
  archived?: number;
}

export function ListToolbar({ matched, labels, loading, searchRef, views, create, fixed = false, hidden = 0, board, menu, archived = 0, searching, ...controls }: ListToolbarProps) {
  const phone = useBelow("md");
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
  const archivedButton = !phone && controls.state.showArchived && (
    <Button variant="outline" aria-pressed className="ml-auto shrink-0" onClick={() => controls.onChange({ showArchived: false })}>
      <ArchiveIcon aria-hidden />
      {copy.lists.display.showingArchived(archived)}
    </Button>
  );
  const countRegion = (
    <span aria-live="polite" data-shown={countShown} className={countShown ? cn(!archivedButton && "ml-auto", "whitespace-nowrap text-count text-faint") : "sr-only"}>
      {matchedText}
      {hidden > 0 && <span className="sr-only">{copy.lists.board.afterCount(hidden)}</span>}
    </span>
  );
  const hiddenText = hidden > 0 && (
    <span aria-hidden data-slot="hidden-count" className="shrink-0 whitespace-nowrap text-count text-faint">
      {copy.lists.board.hidden(hidden)}
    </span>
  );
  const pageMenu = menu && menu.length > 0 && <MoreMenu actions={menu} />;
  const shell = { phone, search: controls.state.search, searching, searchRef, create };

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
                {hiddenText && <div className="ml-auto">{hiddenText}</div>}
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
      newAbove={!fixed}
      tools={
        <>
          {menus}
          {archivedButton}
          {countRegion}
          {!fixed && hiddenText}
          {viewType}
        </>
      }
      after={fixed ? pageMenu : undefined}
      below={
        fixed ? (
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
        )
      }
    />
  );
}
