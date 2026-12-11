import { copy, type DatedGroup } from "@nextrole/shared";
import { EyeIcon } from "lucide-react";
import { useState } from "react";
import { Cue, IconButton } from "../components/IconButton";
import { MenuRule } from "../components/picker/PickerMenu";
import { PickerSurface } from "../components/picker/PickerSurface";
import { CheckSection, CheckSections } from "../lists/ColumnsSection";
import { type ViewChoice, ViewSwitch } from "./ViewSwitch";

interface ShowMenuProps {
  groups: readonly DatedGroup[];
  hidden: ReadonlySet<string>;
  onToggle: (key: string) => void;
  onShowAll: () => void;
  view?: ViewChoice | undefined;
}

export function ShowMenu({ groups, hidden, onToggle, onShowAll, view }: ShowMenuProps) {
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
          <CheckSections touch={touch}>
            <CheckSection
              title={copy.calendar.onCalendar}
              rows={groups.map((group) => ({ key: group.key, label: group.label, checked: !hidden.has(group.key) }))}
              onToggle={onToggle}
              action={off > 0 ? { label: copy.calendar.showAll, icon: EyeIcon, onSelect: onShowAll } : undefined}
              touch={touch}
            />
          </CheckSections>
        </>
      )}
    </PickerSurface>
  );
}
