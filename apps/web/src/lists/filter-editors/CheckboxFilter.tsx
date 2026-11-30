import { copy } from "@nextrole/shared";
import { CheckList } from "../CheckList";
import { type FilterEditorProps, type FilterUi, putFilter } from "./filter-change";

const choices = [
  { value: "checked", checked: true, label: copy.lists.filter.checked, condition: copy.lists.filter.checkedCondition },
  { value: "notChecked", checked: false, label: copy.lists.filter.notChecked, condition: copy.lists.filter.notCheckedCondition },
];

function CheckboxFilter({ field, filter, touch, onChange }: FilterEditorProps<"checkbox">) {
  return (
    <CheckList
      label={field.label}
      name={`filter-${field.key}`}
      choices={choices}
      checked={choices.find(({ checked }) => checked === filter?.checked)?.value ?? ""}
      touch={touch}
      onSelect={(value) => onChange(putFilter({ field: field.key, type: "checkbox", checked: value === "checked" }))}
    />
  );
}

export const checkboxFilter: FilterUi<"checkbox"> = {
  condition: (filter) => choices.find(({ checked }) => checked === filter.checked)?.condition ?? "",
  Editor: CheckboxFilter,
};
