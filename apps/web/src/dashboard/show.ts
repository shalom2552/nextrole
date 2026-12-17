import { copy, showChoices } from "@nextrole/shared";
import type { WidgetPickOption } from "./kind";

export const showOption: WidgetPickOption<number> = {
  label: copy.dashboard.show,
  choices: showChoices.map((value) => ({ value, label: String(value) })),
  default: showChoices[0],
};
