import { copy } from "@nextrole/shared";
import { useState } from "react";
import { CommandItem } from "@/components/ui/command";
import { inputName } from "../components/native-input";
import { PickerSearch } from "../components/picker/PickerSearch";
import { matchesName, PickerCommand, PickerEmpty, PickerList, pickerItem } from "../components/picker/PickerMenu";
import { searchPast } from "./filter-editors/filter-change";

interface CheckListProps {
  label: string;
  name: string;
  choices: readonly { value: string; label: string }[];
  checked: string;
  onSelect: (value: string) => void;
  touch: boolean;
}

// The list sits under its row's title in the Display panel ("Sort"), so it has no heading of its own.
export function CheckList({ label, name, choices, checked, onSelect, touch }: CheckListProps) {
  const [query, setQuery] = useState("");
  const item = pickerItem(touch);
  return (
    <PickerCommand defaultValue={checked} filter={matchesName}>
      {choices.length > searchPast && (
        <PickerSearch value={query} onValueChange={setQuery} name={inputName(name, "search")} label={copy.lists.searchFields} placeholder={copy.lists.searchFields} />
      )}
      <PickerList label={label} touch={touch}>
        <PickerEmpty />
        {choices.map((choice) => (
          <CommandItem
            key={choice.value}
            value={choice.value}
            keywords={[choice.label]}
            data-checked={choice.value === checked}
            aria-checked={choice.value === checked}
            onSelect={() => onSelect(choice.value)}
            className={item}
          >
            <span className="min-w-0 truncate">{choice.label}</span>
          </CommandItem>
        ))}
      </PickerList>
    </PickerCommand>
  );
}
