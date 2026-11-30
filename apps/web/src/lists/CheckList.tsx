import { copy } from "@nextrole/shared";
import { useState } from "react";
import { inputName } from "../components/native-input";
import { PickerSearch } from "../components/picker/PickerSearch";
import { matchesName, PickerChoiceItem, PickerCommand, PickerEmpty, PickerList } from "../components/picker/PickerMenu";
import { searchPast } from "./filter-editors/filter-change";

interface CheckListProps {
  label: string;
  name: string;
  choices: readonly { value: string; label: string }[];
  checked: string;
  onSelect: (value: string) => void;
  touch: boolean;
}

export function CheckList({ label, name, choices, checked, onSelect, touch }: CheckListProps) {
  const [query, setQuery] = useState("");
  return (
    <PickerCommand defaultValue={checked} filter={matchesName}>
      {choices.length > searchPast && (
        <PickerSearch value={query} onValueChange={setQuery} name={inputName(name, "search")} label={copy.lists.searchFields} placeholder={copy.common.search} />
      )}
      <PickerList label={label} touch={touch}>
        <PickerEmpty />
        {choices.map((choice) => (
          <PickerChoiceItem
            key={choice.value}
            value={choice.value}
            keywords={[choice.label]}
            checked={choice.value === checked}
            name={choice.label}
            touch={touch}
            onSelect={() => onSelect(choice.value)}
          />
        ))}
      </PickerList>
    </PickerCommand>
  );
}
