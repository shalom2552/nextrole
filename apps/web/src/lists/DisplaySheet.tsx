import { calendarFields, copy, isTimedCalendarField } from "@nextrole/shared";
import { ChevronRightIcon } from "lucide-react";
import { useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { CalendarModeSwitch } from "../calendar/ViewSwitch";
import { sortDirectionFaces } from "../components/DataTable";
import { IconButton } from "../components/IconButton";
import { MenuRule, MenuScroller } from "../components/picker/PickerMenu";
import { PickerTrigger } from "../components/picker/PickerTrigger";
import { CheckList } from "./CheckList";
import { CheckRows, focusFirstCheck } from "./CheckSection";
import type { CheckedList, DisplayList, ListControls, SwitchSetting } from "./list-controls";
import { flipSort, sortsOneWay } from "./sort-list";
import { SubViewHeader, SubViews, subViewRow } from "./SubViews";
import { availableViewTypes, ViewTypeSwitch } from "./ViewTypeSwitch";

export function DisplaySheet({ lists, switchable, ...controls }: ListControls & { lists: readonly DisplayList[]; switchable: boolean }) {
  const { state, fields, onChange } = controls;
  const timed = state.viewType === "calendar" && isTimedCalendarField(calendarFields(fields).find((field) => field.key === state.calendarField));
  const direction = sortDirectionFaces[state.sort.direction];

  return (
    <SubViews
      touch
      list={(open) => (
        <>
          {switchable && (
            <>
              <div className="flex shrink-0 flex-col gap-buttons px-picker-item-x">
                <ViewTypeSwitch types={availableViewTypes(fields)} state={state} onChange={onChange} disabled={false} text />
                {timed && <CalendarModeSwitch mode={state.calendarMode} onChange={(calendarMode) => onChange({ calendarMode })} fill />}
              </div>
              <MenuRule className="mx-picker-item-x! my-picker-x" />
            </>
          )}
          <div className="grid shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-picker-x gap-y-buttons px-picker-item-x">
            {lists.map((list) => {
              const flips = list.id === "sort" && !sortsOneWay(state, fields);
              return (
                <div key={list.id} className="contents">
                  <span aria-hidden className="text-field-label text-faint">
                    {list.label}
                  </span>
                  <PickerTrigger
                    {...subViewRow(list.id)}
                    onClick={() => open(list.id)}
                    aria-label={list.name}
                    text={list.text}
                    placeholder=""
                    chevron={ChevronRightIcon}
                    className={flips ? undefined : "col-span-2"}
                  />
                  {flips && <IconButton label={direction.label} icon={direction.icon} variant="outline" size="icon" tone="default" onClick={() => onChange(flipSort)} />}
                </div>
              );
            })}
          </div>
          <MenuRule className="mx-picker-item-x! mt-picker-x" />
          <div className="flex shrink-0 flex-col px-picker-item-x">
            {state.viewType === "kanban" && <SwitchRow label={copy.lists.board.hideEmpty} checked={state.hideEmpty} onChange={(hideEmpty) => onChange({ hideEmpty })} />}
            <SwitchRow label={copy.lists.display.showArchived} checked={state.showArchived} onChange={(showArchived) => onChange({ showArchived })} />
          </div>
        </>
      )}
    >
      {(id, back) => {
        const list = lists.find((candidate) => candidate.id === id);
        if (!list) return null;
        if (list.kind === "checks") return <CheckedView list={list} onBack={back} />;
        return (
          <>
            <SubViewHeader title={list.title} onBack={back} />
            <CheckList
              label={list.listLabel}
              name={list.id}
              choices={list.choices}
              checked={list.checked}
              onSelect={(value) => {
                list.onSelect(value);
                back();
              }}
              touch
            />
          </>
        );
      }}
    </SubViews>
  );
}

function SwitchRow({ label, checked, onChange }: SwitchSetting) {
  const id = useId();
  return (
    <label htmlFor={id} data-setting-control className="flex min-h-control cursor-pointer items-center justify-between gap-picker-x">
      <span className="min-w-0 truncate text-field-label text-faint">{label}</span>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

function CheckedView({ list: { title, rows, onToggle, action }, onBack }: { list: CheckedList; onBack: () => void }) {
  const group = useRef<HTMLFieldSetElement>(null);

  function act() {
    action?.onSelect();
    focusFirstCheck(group.current);
  }

  return (
    <>
      <SubViewHeader
        title={title}
        onBack={onBack}
        action={
          action && (
            <Button variant="ghost" aria-label={action.label} className="text-primary-ink!" onClick={act}>
              <action.icon data-icon="inline-start" />
              {action.text}
            </Button>
          )
        }
      />
      <MenuScroller>
        <CheckRows ref={group} aria-label={title} rows={rows} onToggle={onToggle} touch />
      </MenuScroller>
    </>
  );
}
