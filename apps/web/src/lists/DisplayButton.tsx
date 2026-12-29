import { calendarField, calendarFields, copy, groupKeyOf, isDefaultCardFields, isTimedCalendarField, type ListField, type ListState, shownCardFields, toggleCardField } from "@nextrole/shared";
import { EyeIcon, RotateCcwIcon, SlidersHorizontalIcon, SquareCheckIcon } from "lucide-react";
import { type ComponentType, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Cue, IconButton } from "../components/IconButton";
import { MenuRule } from "../components/picker/PickerMenu";
import { PickerSurface } from "../components/picker/PickerSurface";
import { PickerTrigger } from "../components/picker/PickerTrigger";
import { CalendarModeSwitch, calendarModeLabels } from "../calendar/ViewSwitch";
import { type BoardDisplay, showAllColumns, toggleHidden } from "./board-columns";
import { CheckList } from "./CheckList";
import { CheckSection, CheckSections, ColumnsSection, columnsChanged } from "./ColumnsSection";
import { GroupPicker, groupChanged, groupLabel } from "./GroupPicker";
import type { ListControls, PanelPickerProps } from "./list-controls";
import { SortDirection, SortPicker, sortChanged, sortLabel } from "./SortPicker";
import { SubViewHeader, SubViews, subViewRow } from "./SubViews";
import { availableViewTypes, ViewTypeSwitch } from "./ViewTypeSwitch";

interface DisplayProps extends ListControls {
  touch: boolean;
  disabled: boolean;
  fixed?: boolean;
  switchable?: boolean;
  board?: BoardDisplay | undefined;
  select?: { label: string; onSelect: () => void } | undefined;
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

export function DisplayButton({ touch, disabled, fixed = false, switchable = false, board, select, ...controls }: DisplayProps) {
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

  return (
    <PickerSurface open={open && !disabled} onOpenChange={setOpen} title={copy.lists.display.title} slot="toolbar-menu" className="w-filter-menu" trigger={trigger}>
      {(inSheet) => (
        <DisplayPanel
          {...controls}
          fixed={fixed}
          switchable={switchable}
          board={board}
          touch={inSheet}
          select={
            select && {
              label: select.label,
              onSelect: () => {
                setOpen(false);
                select.onSelect();
              },
            }
          }
        />
      )}
    </PickerSurface>
  );
}

type DisplayPicker = "sort" | "group" | "dateField";

function DateFieldPicker({ fields, state: { calendarField: current }, onChange, touch, close }: PanelPickerProps) {
  const choices = calendarFields(fields).map((field) => ({ value: field.key, label: field.label }));
  return (
    <CheckList
      label={copy.lists.display.dateField}
      name="dateField"
      choices={choices}
      checked={current ?? ""}
      onSelect={(value) => {
        onChange({ calendarField: value });
        close();
      }}
      touch={touch}
    />
  );
}

const pickers: Record<DisplayPicker, { title: string; Picker: ComponentType<PanelPickerProps> }> = {
  sort: { title: copy.lists.display.sort, Picker: SortPicker },
  group: { title: copy.lists.display.group, Picker: GroupPicker },
  dateField: { title: copy.lists.display.dateField, Picker: DateFieldPicker },
};

type PanelProps = ListControls & { touch: boolean; fixed: boolean; switchable: boolean; board: BoardDisplay | undefined; select: DisplayProps["select"] };

function DisplayPanel({ touch, fixed, switchable, board, select, ...controls }: PanelProps) {
  const { state, fields } = controls;
  const calendar = state.viewType === "calendar";
  const sort = sortLabel(state, fields);
  const oneWay = fields.find((field) => field.key === state.sort.field)?.oneWay === true;
  const group = groupLabel(state, fields);
  const activeDate = calendar ? fields.find((field) => field.key === state.calendarField) : undefined;
  const dateLabel = activeDate?.label;
  const timedDate = calendar && isTimedCalendarField(activeDate);
  const label = "text-field-label text-faint";
  const onBoard = state.viewType === "kanban" ? board : undefined;
  const sections = calendar ? null : state.viewType !== "kanban" ? <ColumnsSection {...controls} touch={touch} /> : board && <BoardSections {...controls} board={board} touch={touch} />;

  return (
    <SubViews<DisplayPicker>
      touch={touch}
      list={(open) => {
        const box = (id: DisplayPicker) => ({ ...subViewRow(id), onClick: () => open(id) });
        return (
          <>
            {(select || switchable) && (
              <>
                <div className="flex shrink-0 flex-col gap-buttons px-picker-item-x">
                  {select && (
                    <Button variant="outline" onClick={select.onSelect}>
                      <SquareCheckIcon aria-hidden />
                      {select.label}
                    </Button>
                  )}
                  {switchable && <ViewTypeSwitch types={availableViewTypes(fields)} state={state} onChange={controls.onChange} disabled={false} text />}
                  {switchable && timedDate && <CalendarModeSwitch mode={state.calendarMode} onChange={(calendarMode) => controls.onChange({ calendarMode })} fill />}
                </div>
                <MenuRule />
              </>
            )}
            <div className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-picker-x gap-y-buttons px-picker-item-x">
              {calendar ? (
                <>
                  <span aria-hidden className={label}>
                    {copy.lists.display.dateField}
                  </span>
                  <PickerTrigger
                    {...box("dateField")}
                    aria-label={dateLabel === undefined ? copy.lists.display.dateField : copy.lists.display.dateFieldBy(dateLabel)}
                    text={dateLabel}
                    placeholder=""
                    className="col-span-2"
                  />
                </>
              ) : (
                <>
                  <span aria-hidden className={label}>
                    {copy.lists.display.sort}
                  </span>
                  <PickerTrigger
                    {...box("sort")}
                    aria-label={sort === undefined ? copy.lists.display.sort : copy.lists.display.sortedBy(sort)}
                    text={sort}
                    placeholder=""
                    className={oneWay ? "col-span-2" : undefined}
                  />
                  {!oneWay && <SortDirection {...controls} />}
                  {!fixed && (
                    <>
                      <span aria-hidden className={label}>
                        {copy.lists.display.group}
                      </span>
                      <PickerTrigger
                        {...box("group")}
                        aria-label={group === undefined ? copy.lists.display.noGrouping : copy.lists.display.groupedBy(group)}
                        text={group ?? copy.lists.display.noGrouping}
                        placeholder={copy.lists.display.noGrouping}
                        className="col-span-2"
                      />
                    </>
                  )}
                </>
              )}
              {onBoard && <SwitchRow label={copy.lists.board.hideEmpty} checked={state.hideEmpty} onChange={(hideEmpty) => controls.onChange({ hideEmpty })} />}
              <SwitchRow label={copy.lists.display.showArchived} checked={state.showArchived} onChange={(showArchived) => controls.onChange({ showArchived })} />
            </div>
            {sections && (
              <>
                <MenuRule />
                <CheckSections touch={touch}>{sections}</CheckSections>
              </>
            )}
          </>
        );
      }}
    >
      {(id, back) => {
        const { title, Picker } = pickers[id];
        return (
          <>
            <SubViewHeader title={title} onBack={back} />
            <Picker {...controls} touch={touch} close={back} />
          </>
        );
      }}
    </SubViews>
  );
}

function SwitchRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  const id = useId();
  return (
    <label htmlFor={id} data-setting-control className="col-span-3 flex min-h-control cursor-pointer items-center justify-between gap-picker-x">
      <span className="min-w-0 truncate text-field-label text-faint">{label}</span>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

function BoardSections({ state, onChange, board, touch }: Pick<ListControls, "state" | "onChange"> & { board: BoardDisplay; touch: boolean }) {
  const hidden = new Set(state.hiddenColumns);
  const rows = board.columns.map((column) => {
    const key = groupKeyOf(column.key);
    return { key, label: column.label, color: column.color, checked: !hidden.has(key), note: column.hidden === "empty" ? copy.lists.board.emptyNote : undefined };
  });
  const shown = new Set(shownCardFields(state.cardFields, board.cards));
  return (
    <>
      <CheckSection
        title={board.title}
        rows={rows}
        onToggle={(key) => onChange((current) => ({ hiddenColumns: toggleHidden(current.hiddenColumns, board, key) }))}
        action={board.hidden > 0 ? { label: copy.lists.board.showAll, icon: EyeIcon, onSelect: () => onChange(showAllColumns) } : undefined}
        touch={touch}
      />
      <CheckSection
        title={copy.lists.board.cardFields}
        rows={board.cards.choices.map((field) => ({ key: field.key, label: field.label, checked: field.title || shown.has(field.key), fixed: field.title }))}
        onToggle={(key) => onChange((current) => ({ cardFields: toggleCardField(current.cardFields, board.cards, key) }))}
        action={
          isDefaultCardFields(state.cardFields, board.cards)
            ? undefined
            : { label: copy.lists.board.cardFieldsReset, text: copy.common.reset, icon: RotateCcwIcon, onSelect: () => onChange({ cardFields: null }) }
        }
        touch={touch}
        ruled
      />
    </>
  );
}
