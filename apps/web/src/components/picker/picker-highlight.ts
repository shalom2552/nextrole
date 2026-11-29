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
}

export function usePickerHighlight({ ids, current, none = false, more = false, canCreate, failure }: HighlightRows) {
  const [active, setActive] = useState("");
  const values = [...(none ? [pickerValues.none] : []), ...ids, ...(more ? [pickerValues.more] : []), ...(canCreate ? [pickerValues.create] : []), ...(failure ? [pickerValues.retry] : [])];
  const highlighted = values.includes(active) ? active : current !== undefined && values.includes(current) ? current : (values[0] ?? "");
  return { highlighted, setActive };
}
