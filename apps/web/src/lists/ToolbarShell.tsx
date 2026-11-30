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
  newAbove?: boolean;
  tools?: ReactNode;
  after?: ReactNode;
  below?: ReactNode;
}

export function ToolbarShell({ phone, search, searching, searchRef, create, above, newAbove = false, tools, after, below }: ToolbarShellProps) {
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

  const end = (newButton || after) && (
    <div className="ml-auto flex shrink-0 items-center gap-buttons">
      {newButton}
      {after}
    </div>
  );
  return (
    <div data-slot="list-toolbar" className="flex flex-col gap-list-toolbar-rows py-list-toolbar-y">
      {above !== undefined && (
        <ActionRow>
          {above}
          {newAbove && end}
        </ActionRow>
      )}
      <ActionRow>
        <div className="w-list-search min-w-0">{field}</div>
        {tools}
        {!newAbove && end}
      </ActionRow>
      {below}
    </div>
  );
}
