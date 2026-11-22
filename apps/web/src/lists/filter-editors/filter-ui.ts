import type { FilterType, ListContext, ListField, ListFilter } from "@nextrole/shared";
import { checkboxFilter } from "./CheckboxFilter";
import { dateFilter } from "./DateFilter";
import type { FilterUi } from "./filter-change";
import { fixedFilter } from "./FixedFilter";
import { numberFilter } from "./NumberFilter";
import { optionsFilter } from "./OptionsFilter";

const filterUis: { [T in FilterType]: FilterUi<T> } = {
  number: numberFilter,
  date: dateFilter,
  options: optionsFilter,
  checkbox: checkboxFilter,
  fixed: fixedFilter,
};

export const filterUiOf = <T extends FilterType>(type: T): FilterUi<T> => filterUis[type];

export function filterCondition(filter: ListFilter, field: ListField, context: ListContext): string {
  return filterUiOf(filter.type).condition(filter, field, context);
}
