import { calendarField, copy, isDefaultCardFields, isTimedCalendarField, type ListField, type ListState, shownCardFields } from "@nextrole/shared";
import { SlidersHorizontalIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { calendarModeLabels } from "../calendar/ViewSwitch";
import { Cue, IconButton } from "../components/IconButton";
import { PickerSurface } from "../components/picker/PickerSurface";
import { SideMenu } from "../components/SideMenu";
import type { BoardDisplay } from "./board-columns";
import { columnsChanged } from "./columns-list";
import { displayLists } from "./display-lists";
import { DisplayMenu } from "./DisplayMenu";
import { DisplaySheet } from "./DisplaySheet";
import { groupChanged } from "./group-list";
import type { ListControls } from "./list-controls";
import { sortChanged } from "./sort-list";

interface DisplayProps extends ListControls {
  touch: boolean;
  disabled: boolean;
  fixed?: boolean;
  switchable?: boolean;
  board?: BoardDisplay | undefined;
}

const viewTypeChanged = ({ viewType }: ListState) => (viewType === "kanban" ? copy.lists.display.kanbanChanged : viewType === "calendar" ? copy.lists.display.calendarChanged : null);

const hideEmptyChanged = ({ hideEmpty }: ListState) => (hideEmpty ? copy.lists.board.hideEmptyChanged : null);

const showArchivedChanged = ({ showArchived }: ListState) => (showArchived ? copy.lists.display.showArchivedChanged : null);

const dateFieldLabel = (state: ListState, fields: readonly ListField[]) => fields.find((field) => field.key === state.calendarField)?.label;

const dateFieldChanged = (state: ListState, fields: readonly ListField[]) => {
  if (state.viewType !== "calendar" || state.calendarField === calendarField(fields, null)) return null;
  const label = dateFieldLabel(state, fields);
  return label === undefined ? null : copy.lists.display.dateFieldChanged(label);
};

const calendarModeChanged = (state: ListState, fields: readonly ListField[]) => {
  if (state.viewType !== "calendar" || state.calendarMode === "month") return null;
  const active = fields.find((field) => field.key === state.calendarField);
  return isTimedCalendarField(active) ? copy.lists.display.calendarModeChanged(calendarModeLabels[state.calendarMode]) : null;
};

export function DisplayButton({ touch, disabled, fixed = false, switchable = false, board, ...controls }: DisplayProps) {
  const [open, setOpen] = useState(false);
  const calendar = controls.state.viewType === "calendar";
  const changes = calendar
    ? [...(switchable ? [viewTypeChanged] : []), dateFieldChanged, calendarModeChanged, showArchivedChanged]
    : [...(switchable ? [viewTypeChanged] : []), sortChanged, ...(fixed ? [] : [groupChanged]), ...(controls.state.viewType === "kanban" ? [hideEmptyChanged] : [columnsChanged]), showArchivedChanged];
  const onBoard = controls.state.viewType === "kanban" ? board : undefined;
  const boardChanged = onBoard
    ? [
        ...(onBoard.picked > 0 ? [copy.lists.board.hidden(onBoard.picked)] : []),
        ...(isDefaultCardFields(controls.state.cardFields, onBoard.cards) ? [] : [copy.lists.board.cardFieldsChanged(shownCardFields(controls.state.cardFields, onBoard.cards).length)]),
      ]
    : [];
  const changed = disabled ? [] : [...changes.flatMap((change) => change(controls.state, controls.fields) ?? []), ...boardChanged];
  const name = copy.lists.display.name(changed);
  const cue = changed.length > 0 && <Cue slot="display-cue" />;

  const trigger = touch ? (
    <IconButton label={name} tooltip={copy.lists.display.tooltip} icon={SlidersHorizontalIcon} variant="outline" size="icon" disabled={disabled} className="relative" badge={cue} />
  ) : (
    <Button variant="outline" aria-label={name} disabled={disabled} className="relative">
      <SlidersHorizontalIcon aria-hidden />
      {copy.lists.display.title}
      {cue}
    </Button>
  );

  const lists = displayLists(controls, { fixed, board });

  if (touch)
    return (
      <PickerSurface open={open && !disabled} onOpenChange={setOpen} title={copy.lists.display.title} slot="toolbar-menu" className="w-filter-menu" trigger={trigger}>
        {() => <DisplaySheet {...controls} lists={lists} switchable={switchable} />}
      </PickerSurface>
    );
  return (
    <SideMenu open={open && !disabled} onOpenChange={setOpen} className="w-filter-menu" trigger={trigger}>
      <DisplayMenu {...controls} lists={lists} />
    </SideMenu>
  );
}
