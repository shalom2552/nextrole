import { CommandGroup, CommandItem } from "@/components/ui/command";
import { PickerCommand, PickerList, pickerItem } from "../components/picker/PickerMenu";

interface CheckListProps {
  label: string;
  choices: readonly { value: string; label: string }[];
  checked: string;
  onSelect: (value: string) => void;
  touch: boolean;
}

// On touch the list sits in the Display sheet under its menu's title ("Sort"), so a heading ("Sort by") would say it twice.
export function CheckList({ label, choices, checked, onSelect, touch }: CheckListProps) {
  const item = pickerItem(touch);
  return (
    <PickerCommand defaultValue={checked}>
      <PickerList label={label} touch={touch}>
        <CommandGroup
          heading={touch ? undefined : label}
          className="p-0 **:[[cmdk-group-heading]]:px-picker-item-x **:[[cmdk-group-heading]]:py-picker-item-y **:[[cmdk-group-heading]]:text-field-label **:[[cmdk-group-heading]]:text-faint"
        >
          {choices.map((choice) => (
            <CommandItem
              key={choice.value}
              value={choice.value}
              data-checked={choice.value === checked}
              aria-checked={choice.value === checked}
              onSelect={() => onSelect(choice.value)}
              className={item}
            >
              <span className="min-w-0 truncate">{choice.label}</span>
            </CommandItem>
          ))}
        </CommandGroup>
      </PickerList>
    </PickerCommand>
  );
}
