import { copy } from "@nextrole/shared";
import { SettingsIcon } from "lucide-react";
import { useState } from "react";
import { CommandGroup, CommandItem } from "@/components/ui/command";
import { IconButton } from "../components/IconButton";
import { PickerCommand, PickerList, pickerGroup, pickerItem } from "../components/picker/PickerMenu";
import { PickerSurface } from "../components/picker/PickerSurface";
import { useDashboardEdit } from "./api";
import { isPickOption, type WidgetBodyProps, type WidgetOptionValues } from "./kind";
import type { ShownWidget } from "./kinds";

interface WidgetOptionsMenuProps {
  shown: ShownWidget;
  parts: WidgetBodyProps;
}

const itemValue = (key: string, value: unknown) => `${key}:${String(value)}`;

export function WidgetOptionsMenu({ shown: { widget, kind }, parts }: WidgetOptionsMenuProps) {
  const [open, setOpen] = useState(false);
  const edit = useDashboardEdit();
  const { title, options } = parts;
  const name = copy.dashboard.settings(title);
  const picks = Object.entries(kind.options).flatMap(([key, option]) => (isPickOption(option) ? [[key, option] as const] : []));
  const [first] = picks;
  const { Menu } = kind;
  const save = (values: Partial<WidgetOptionValues>) =>
    edit.mutateAsync({ options: { id: widget.id, options: values } }).then(
      () => null,
      () => null,
    );

  return (
    <PickerSurface
      open={open}
      onOpenChange={setOpen}
      title={name}
      slot="widget-options"
      align="end"
      className="w-filter-menu"
      trigger={<IconButton label={name} icon={SettingsIcon} data-edge="end" />}
    >
      {(touch) =>
        Menu ? (
          <Menu {...parts} save={save} touch={touch} close={() => setOpen(false)} />
        ) : (
          <PickerCommand defaultValue={first && itemValue(first[0], options[first[0]])}>
            <PickerList label={name} touch={touch}>
              {picks.map(([key, option]) => (
                <CommandGroup key={key} heading={option.label} className={pickerGroup}>
                  {option.choices.map((choice) => {
                    const checked = choice.value === options[key];
                    return (
                      <CommandItem
                        key={itemValue(key, choice.value)}
                        value={itemValue(key, choice.value)}
                        data-checked={checked}
                        aria-checked={checked}
                        onSelect={() => {
                          if (widget.options[key] !== choice.value) edit.mutate({ options: { id: widget.id, options: { [key]: choice.value } } });
                        }}
                        className={pickerItem(touch)}
                      >
                        <span className="min-w-0 truncate">{choice.label}</span>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              ))}
            </PickerList>
          </PickerCommand>
        )
      }
    </PickerSurface>
  );
}
