import { copy, type DatedGroup, type WeekAsked } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { ChevronRightIcon, CircleAlertIcon, EyeIcon, TargetIcon } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Cue, IconButton } from "../components/IconButton";
import { MenuRowIcon, MenuRule, menuRow, PickerAction } from "../components/picker/PickerMenu";
import { fitMenu, PickerSurface } from "../components/picker/PickerSurface";
import { DialogViewBody, useDialogStack } from "../components/ResponsiveDialog";
import { GoalsThisWeek } from "../goals/WeekGoals";
import { CheckSection, CheckSections } from "../lists/CheckSection";
import { calendarSettingsPath } from "../settings/paths";
import { type ViewChoice, ViewSwitch } from "./ViewSwitch";

export interface CalendarFilter {
  list: readonly { id: string; name: string }[];
  hidden: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onShowAll: () => void;
  failed: boolean;
  onRetry?: (() => void) | undefined;
}

interface ShowMenuProps {
  groups: readonly DatedGroup[];
  hidden: ReadonlySet<string>;
  onToggle: (key: string) => void;
  onShowAll: () => void;
  calendars?: CalendarFilter | undefined;
  view?: ViewChoice | undefined;
  goals?: WeekAsked | undefined;
  note?: string | undefined;
}

export function ShowMenu({ groups, hidden, onToggle, onShowAll, calendars, view, goals, note }: ShowMenuProps) {
  const [open, setOpen] = useState(false);
  const offGroups = groups.filter((group) => hidden.has(group.key)).length;
  const offCalendars = calendars ? calendars.list.filter((calendar) => calendars.hidden.has(calendar.id)).length : 0;
  const off = offGroups + offCalendars;
  const trigger = (
    <IconButton
      label={off > 0 ? copy.calendar.showHidden(off) : copy.calendar.show}
      tooltip={copy.calendar.show}
      icon={EyeIcon}
      variant="outline"
      size="icon"
      className="relative"
      badge={off > 0 && <Cue slot="show-cue" />}
    />
  );
  return (
    <PickerSurface open={open} onOpenChange={setOpen} title={copy.calendar.show} slot="toolbar-menu" align="end" className={fitMenu} trigger={trigger}>
      {(touch) => (
        <>
          {view && (
            <>
              <div className="shrink-0 px-picker-item-x">
                <ViewSwitch {...view} fill />
              </div>
              <MenuRule />
            </>
          )}
          {goals && <GoalsRow touch={touch} asked={goals} />}
          <CheckSections touch={touch}>
            <CheckSection
              title={copy.calendar.onCalendar}
              rows={groups.map((group) => ({ key: group.key, label: group.label, checked: !hidden.has(group.key) }))}
              onToggle={onToggle}
              action={offGroups > 0 ? { label: copy.calendar.showAll, icon: EyeIcon, onSelect: onShowAll } : undefined}
              touch={touch}
            />
            {calendars && calendars.list.length > 0 && (
              <CheckSection
                title={copy.calendar.calendars}
                rows={calendars.list.map((calendar) => ({ key: calendar.id, label: calendar.name, checked: !calendars.hidden.has(calendar.id) }))}
                onToggle={calendars.onToggle}
                action={offCalendars > 0 ? { label: copy.calendar.showAll, icon: EyeIcon, onSelect: calendars.onShowAll } : undefined}
                touch={touch}
              />
            )}
          </CheckSections>
          {calendars?.failed && (
            <>
              <MenuRule />
              {calendars.onRetry ? (
                <PickerAction label={copy.calendar.syncFailed} icon={CircleAlertIcon} touch={touch} destructive onSelect={calendars.onRetry} />
              ) : (
                <Link to={calendarSettingsPath} onClick={() => setOpen(false)} className={cn(menuRow(touch), "text-destructive")}>
                  <MenuRowIcon icon={CircleAlertIcon} />
                  <span className="min-w-0 flex-1 truncate">{copy.calendar.syncFailed}</span>
                  <ChevronRightIcon aria-hidden className="size-icon shrink-0 opacity-menu-icon" />
                </Link>
              )}
            </>
          )}
          {note && <p className="shrink-0 px-picker-item-x py-menu-pad text-field-label text-faint">{note}</p>}
        </>
      )}
    </PickerSurface>
  );
}

function GoalsRow({ touch, asked }: { touch: boolean; asked: WeekAsked }) {
  const stack = useDialogStack();
  if (!stack) return null;
  const title = copy.goals.thisWeek;
  const open = () =>
    stack.push({
      title,
      content: (
        <DialogViewBody>
          <GoalsThisWeek asked={asked} />
        </DialogViewBody>
      ),
    });
  return (
    <>
      <button type="button" data-slot="picker-action" onClick={open} className={menuRow(touch)}>
        <MenuRowIcon icon={TargetIcon} />
        <span className="min-w-0 flex-1 truncate text-start">{title}</span>
        <ChevronRightIcon aria-hidden className="size-icon shrink-0 opacity-menu-icon" />
      </button>
      <MenuRule />
    </>
  );
}
