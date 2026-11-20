import { copy, isNewList, type ListChoice, customFieldSettingLabels } from "@nextrole/shared";
import { useMemo } from "react";
import { useListChoices } from "../option-lists/api";
import { inputName } from "../components/native-input";
import { ChoiceField } from "./ChoiceField";

const newListValue = "new-list";
// A new list by a typed name, as a choice value.
const namedListValue = "new-list:";

interface ListPickerProps {
  id: string;
  value: ListChoice | null;
  fieldName: string;
  onSave: (list: ListChoice) => string | null | Promise<string | null>;
  error?: string;
  footer?: { label: string; onSelect: () => void };
}

export function ListPicker({ id, value, fieldName, onSave, error, footer }: ListPickerProps) {
  const { choices: listChoices, userLists } = useListChoices();
  const choices = useMemo(() => [{ value: newListValue, label: copy.fields.list.newTitle }, ...listChoices], [listChoices]);
  const fresh = value !== null && isNewList(value);

  return (
    <ChoiceField
      id={id}
      label={customFieldSettingLabels.list}
      value={fresh ? newListValue : value}
      placeholder={copy.fields.list.placeholder}
      display={fresh ? copy.fields.list.newTitle : undefined}
      choices={choices}
      error={error}
      footer={footer}
      search={{
        name: inputName(id, "search"),
        placeholder: copy.optionLists.picker.searchOrCreate,
        create: { label: copy.fields.list.create, value: (typed) => `${namedListValue}${typed}` },
      }}
      more={{ load: userLists, failed: copy.fields.list.loadError }}
      onSave={(next) => {
        if (next.startsWith(namedListValue)) return onSave({ new: next.slice(namedListValue.length) });
        return onSave(next === newListValue ? { new: fresh ? value.new : fieldName } : next);
      }}
    />
  );
}
