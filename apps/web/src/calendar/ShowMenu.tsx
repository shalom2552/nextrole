import { copy, type DatedGroup, type WeekAsked } from "@nextrole/shared";
import { ChevronRightIcon, EyeIcon, TargetIcon } from "lucide-react";
import { useState } from "react";
import { Cue, IconButton } from "../components/IconButton";
import { MenuRowIcon, MenuRule, menuRow } from "../components/picker/PickerMenu";
import { PickerSurface } from "../components/picker/PickerSurface";
import { DialogViewBody, useDialogStack } from "../components/ResponsiveDialog";
import { GoalsThisWeek } from "../goals/WeekGoals";
import { CheckSection, CheckSections } from "../lists/ColumnsSection";
import { type ViewChoice, ViewSwitch } from "./ViewSwitch";

interface ShowMenuProps {
  groups: readonly DatedGroup[];
  hidden: ReadonlySet<string>;
  onToggle: (key: string) => void;
  onShowAll: () => void;
  view?: ViewChoice | undefined;
  goals?: WeekAsked | undefined;
  note?: string | undefined;
}

export function ShowMenu({ groups, hidden, onToggle, onShowAll, view, goals, note }: ShowMenuProps) {
  const [open, setOpen] = useState(false);
  const off = groups.filter((group) => hidden.has(group.key)).length;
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
    <PickerSurface open={open} onOpenChange={setOpen} title={copy.calendar.show} slot="toolbar-menu" align="end" className="w-filter-menu" trigger={trigger}>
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
              action={off > 0 ? { label: copy.calendar.showAll, icon: EyeIcon, onSelect: onShowAll } : undefined}
              touch={touch}
            />
          </CheckSections>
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
