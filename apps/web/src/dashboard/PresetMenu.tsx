import { copy, dashboardPresets, type PresetKey } from "@nextrole/shared";
import { Columns3Icon } from "lucide-react";
import { useState } from "react";
import { CommandItem } from "@/components/ui/command";
import { IconButton } from "../components/IconButton";
import { PickerCommand, PickerList, pickerItem, pickerNote } from "../components/picker/PickerMenu";
import { PickerSurface } from "../components/picker/PickerSurface";

const words = copy.dashboard.edit;
const label = words.layout;

interface PresetMenuProps {
  preset: PresetKey;
  shown: number;
  onPick: (preset: PresetKey) => void;
}

export function PresetMenu({ preset, shown, onPick }: PresetMenuProps) {
  const [open, setOpen] = useState(false);
  return (
    <PickerSurface
      open={open}
      onOpenChange={setOpen}
      title={label}
      slot="preset-menu"
      align="end"
      trigger={<IconButton label={label} icon={Columns3Icon} variant="outline" size="icon" tone="default" />}
    >
      {(touch) => (
        <PickerCommand defaultValue={preset}>
          <PickerList label={label} touch={touch}>
            {dashboardPresets.map(({ key, name, columns }) => {
              const checked = key === preset;
              return (
                <CommandItem
                  key={key}
                  value={key}
                  data-checked={checked}
                  aria-checked={checked}
                  onSelect={() => {
                    setOpen(false);
                    if (!checked) onPick(key);
                  }}
                  className={pickerItem(touch)}
                >
                  <PresetPicture columns={columns} />
                  <span className="min-w-0 truncate">{name}</span>
                </CommandItem>
              );
            })}
          </PickerList>
          {shown === 2 && <p className={pickerNote}>{words.twoColumns}</p>}
        </PickerCommand>
      )}
    </PickerSurface>
  );
}

function PresetPicture({ columns }: { columns: readonly number[] }) {
  return (
    <span aria-hidden data-slot="preset-picture" className="flex h-icon w-preset-picture shrink-0 gap-preset-picture-gap opacity-menu-icon">
      {columns.map((share, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the columns of a fixed preset, never reordered.
        <span key={index} style={{ flexGrow: share }} className="basis-0 rounded-preset-column bg-current" />
      ))}
    </span>
  );
}
