import { copy } from "@nextrole/shared";
import type { WidgetOption } from "./kind";

export const showChoices = [5, 10, 20] as const;

export const showOption = (shown: (n: number) => string): WidgetOption<number> => ({
  label: copy.dashboard.show,
  choices: showChoices.map((value) => ({ value, label: shown(value) })),
  default: showChoices[0],
});
