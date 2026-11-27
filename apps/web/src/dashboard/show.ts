import { copy, showChoices } from "@nextrole/shared";
import type { WidgetPickOption } from "./kind";

export const showOption = (shown: (n: number) => string): WidgetPickOption<number> => ({
  label: copy.dashboard.show,
  choices: showChoices.map((value) => ({ value, label: shown(value) })),
  default: showChoices[0],
});
