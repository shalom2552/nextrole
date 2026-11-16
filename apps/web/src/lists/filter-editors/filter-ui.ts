import type { FilterType, ListContext, ListField, ListFilter } from "@jobtracker/shared";
import { checkboxFilter } from "./CheckboxFilter";
import { dateFilter } from "./DateFilter";
import type { FilterUi } from "./filter-change";
import { numberFilter } from "./NumberFilter";
import { optionsFilter } from "./OptionsFilter";

// Keyed by every filter type, so a new one does not compile until it has its words and its editor.
const filterUis: { [T in FilterType]: FilterUi<T> } = {
  number: numberFilter,
  date: dateFilter,
  options: optionsFilter,
  checkbox: checkboxFilter,
};

export const filterUiOf = <T extends FilterType>(type: T): FilterUi<T> => filterUis[type];

export function filterCondition(filter: ListFilter, field: ListField, context: ListContext): string {
  return filterUiOf(filter.type).condition(filter, field, context);
}

export const filterText = (filter: ListFilter, field: ListField, context: ListContext) => `${field.label}: ${filterCondition(filter, field, context)}`;
