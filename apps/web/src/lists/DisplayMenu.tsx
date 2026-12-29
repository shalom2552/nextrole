import { copy } from "@nextrole/shared";
import { createElement } from "react";
import { Button } from "@/components/ui/button";
import { cutTitle } from "../components/cut-title";
import { sortDirectionFaces } from "../components/DataTable";
import { HoverTip } from "../components/HoverTip";
import { MenuRule } from "../components/picker/PickerMenu";
import { MenuButton, MenuCheck, MenuChoices, MenuSwitch, SideList } from "../components/SideMenu";
import { ColorDot } from "../option-lists/OptionBadge";
import type { CheckedList, DisplayList, ListControls } from "./list-controls";
import { flipSort, sortsOneWay } from "./sort-list";

export function DisplayMenu({ lists, ...controls }: ListControls & { lists: readonly DisplayList[] }) {
  const { state, fields, onChange } = controls;
  return (
    <>
      <div className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] gap-x-picker-x gap-y-buttons py-picker-item-y">
        {lists.map((list) => (
          <SideList
            key={list.id}
            label={list.label}
            name={list.name}
            text={list.text}
            title={list.title}
            end={list.id === "sort" && !sortsOneWay(state, fields) ? <FlipSort {...controls} /> : undefined}
            action={list.kind === "checks" ? list.action : undefined}
          >
            {list.kind === "choice" ? <MenuChoices choices={list.choices} checked={list.checked} onSelect={list.onSelect} /> : <CheckedRows {...list} />}
          </SideList>
        ))}
      </div>
      <MenuRule className="mx-picker-item-x mt-buttons" />
      {state.viewType === "kanban" && <MenuSwitch label={copy.lists.board.hideEmpty} checked={state.hideEmpty} onChange={(hideEmpty) => onChange({ hideEmpty })} />}
      <MenuSwitch label={copy.lists.display.showArchived} checked={state.showArchived} onChange={(showArchived) => onChange({ showArchived })} />
    </>
  );
}

function FlipSort({ state, onChange }: Pick<ListControls, "state" | "onChange">) {
  const { label, icon } = sortDirectionFaces[state.sort.direction];
  return (
    <HoverTip tip={label}>
      <MenuButton asChild aria-label={label} onPress={() => onChange(flipSort)}>
        <Button variant="outline" size="icon" className="data-highlighted:border-rule-strong data-highlighted:bg-muted">
          {createElement(icon)}
        </Button>
      </MenuButton>
    </HoverTip>
  );
}

function CheckedRows({ rows, onToggle }: CheckedList) {
  return (
    <>
      {rows.map((row) => (
        <MenuCheck key={row.key} checked={row.checked} disabled={row.fixed} onToggle={() => onToggle(row.key)}>
          {row.color !== undefined && <ColorDot hex={row.color} />}
          <span {...cutTitle(row.label)} className="min-w-0 truncate">
            {row.label}
          </span>
          {row.note !== undefined && <span className="ml-auto shrink-0 text-faint">{row.note}</span>}
        </MenuCheck>
      ))}
    </>
  );
}
