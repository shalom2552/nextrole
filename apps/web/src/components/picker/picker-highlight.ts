import { useState } from "react";

export const pickerValues = { none: "none", more: "more", create: "create", retry: "retry" } as const;

export const canAdd = (typed: string, names: readonly string[]) => typed !== "" && !names.some((name) => name.toLowerCase() === typed.toLowerCase());

interface HighlightRows {
  ids: readonly string[];
  current: string | undefined;
  none?: boolean;
  more?: boolean;
  canCreate: boolean;
  failure: boolean;
  rowsFor?: string;
}

export function usePickerHighlight({ ids, current, none = false, more = false, canCreate, failure, rowsFor = "" }: HighlightRows) {
  const [chosen, setChosen] = useState({ value: "", rowsFor });
  const active = chosen.rowsFor === rowsFor ? chosen.value : "";
  const values = [...(none ? [pickerValues.none] : []), ...ids, ...(more ? [pickerValues.more] : []), ...(canCreate ? [pickerValues.create] : []), ...(failure ? [pickerValues.retry] : [])];
  const highlighted = values.includes(active) ? active : current !== undefined && values.includes(current) ? current : (values[0] ?? "");
  return { highlighted, setActive: (value: string) => setChosen({ value, rowsFor }) };
}
