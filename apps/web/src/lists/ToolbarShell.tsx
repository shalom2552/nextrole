import type { ReactNode, Ref } from "react";
import { ActionRow } from "../components/page-parts";
import { cn } from "@/lib/utils";
import { type ListCreate, ListNewButton } from "./ListNewButton";
import { SearchField } from "./SearchField";
import type { ListStateHandle } from "./use-list-state";

export interface ToolbarShellProps {
  phone: boolean;
  search: string;
  searching: Pick<ListStateHandle, "typeSearch" | "settleSearch">;
  searchRef?: Ref<HTMLTextAreaElement>;
  create?: ListCreate;
  above?: ReactNode;
  tools?: ReactNode;
  aside?: ReactNode;
  after?: ReactNode;
  below?: ReactNode;
}

export function ToolbarShell({ phone, search, searching, searchRef, create, above, tools, aside, after, below }: ToolbarShellProps) {
  const field = <SearchField ref={searchRef} value={search} onChange={searching.typeSearch} onSettle={searching.settleSearch} />;
  const newButton = create && <ListNewButton create={create} phone={phone} />;

  if (phone) {
    return (
      <div data-slot="list-toolbar" className="flex flex-col gap-list-toolbar-rows pt-list-toolbar-y pb-list-toolbar-rows">
        {above}
        <ActionRow>
          <div className="min-w-0 flex-1">{field}</div>
          {tools}
          {newButton}
          {after}
        </ActionRow>
        {below}
      </div>
    );
  }

  const searchRow = (
    <ActionRow className={cn("min-w-0 flex-wrap", above === undefined ? "col-span-2" : "row-2")}>
      <div className="max-w-list-search min-w-0 grow basis-list-search-min">{field}</div>
      {tools}
    </ActionRow>
  );
  return (
    <div data-slot="list-toolbar" className="flex flex-col gap-list-toolbar-rows py-list-toolbar-y">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-start gap-x-buttons gap-y-list-toolbar-rows">
        <div data-slot="toolbar-side" className="contents">
          {above !== undefined && <ActionRow className="col-span-2 min-w-0">{above}</ActionRow>}
          {searchRow}
        </div>
        {(newButton || after || aside) && (
          <div data-slot="toolbar-side" className="contents">
            <ActionRow data-slot="page-actions" className="col-start-3 row-1 justify-self-end">
              {newButton}
              {after}
            </ActionRow>
            {aside && <ActionRow className="col-[2/4] row-2 justify-self-end">{aside}</ActionRow>}
          </div>
        )}
      </div>
      {below}
    </div>
  );
}
