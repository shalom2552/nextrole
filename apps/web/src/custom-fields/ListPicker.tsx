import { isNewList, type ListChoice, customFieldSettingLabels } from "@jobtracker/shared";
import { useMemo } from "react";
import { useListChoices } from "../option-lists/api";
import { ChoiceField } from "./ChoiceField";

const newListValue = "new-list";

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
  const choices = useMemo(() => [{ value: newListValue, label: "New list" }, ...listChoices], [listChoices]);
  const fresh = value !== null && isNewList(value);

  return (
    <ChoiceField
      id={id}
      label={customFieldSettingLabels.list}
      value={fresh ? newListValue : value}
      placeholder="Choose a list"
      display={fresh ? `New list${value.new ? ` (${value.new})` : ""}` : undefined}
      choices={choices}
      error={error}
      footer={footer}
      more={{ load: userLists, failed: "Couldn't load your lists." }}
      onSave={(next) => onSave(next === newListValue ? { new: fresh ? value.new : fieldName } : next)}
    />
  );
}
