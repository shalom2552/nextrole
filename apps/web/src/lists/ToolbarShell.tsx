import type { ReactNode, Ref } from "react";
import { ActionRow } from "../components/page-parts";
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
    <ActionRow className="flex-wrap">
      <div className="max-w-list-search min-w-0 grow basis-list-search-min">{field}</div>
      {tools}
    </ActionRow>
  );
  return (
    <div data-slot="list-toolbar" className="flex flex-col gap-list-toolbar-rows py-list-toolbar-y">
      <div className="flex items-start gap-buttons">
        <div data-slot="toolbar-side" className="flex min-w-0 flex-1 flex-col gap-list-toolbar-rows">
          {above !== undefined && <ActionRow>{above}</ActionRow>}
          {searchRow}
        </div>
        {(newButton || after || aside) && (
          <div data-slot="toolbar-side" className="flex shrink-0 flex-col items-end gap-list-toolbar-rows">
            <ActionRow data-slot="page-actions">
              {newButton}
              {after}
            </ActionRow>
            {aside && <ActionRow>{aside}</ActionRow>}
          </div>
        )}
      </div>
      {below}
    </div>
  );
}
