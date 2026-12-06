import { useState } from "react";

export const pickerValues = { none: "none", more: "more", create: "create", retry: "retry" } as const;

export const canAdd = (typed: string, names: readonly string[]) => typed !== "" && !names.some((name) => name.toLowerCase() === typed.toLowerCase());

interface HighlightRows {
  ids: readonly string[];
  waiting?: boolean;
  current: string | undefined;
  none?: boolean;
  more?: boolean;
  canCreate: boolean;
  failure: boolean;
  rest?: readonly string[];
  rowsFor?: string;
}

export function usePickerHighlight({ ids, waiting = false, current, none = false, more = false, canCreate, failure, rest = [], rowsFor = "" }: HighlightRows) {
  const [chosen, setChosen] = useState({ value: "", rowsFor });
  const active = chosen.rowsFor === rowsFor ? chosen.value : "";
  const found = waiting ? [] : ids;
  const values = [...(none ? [pickerValues.none] : []), ...found, ...(more ? [pickerValues.more] : []), ...(canCreate ? [pickerValues.create] : []), ...(failure ? [pickerValues.retry] : []), ...rest];
  const highlighted = values.includes(active) ? active : current !== undefined && values.includes(current) ? current : (values[0] ?? "");
  const [held, setHeld] = useState(highlighted);
  if (!waiting && held !== highlighted) setHeld(highlighted);
  return { highlighted, held: waiting ? held : highlighted, setActive: (value: string) => setChosen({ value, rowsFor }) };
}
