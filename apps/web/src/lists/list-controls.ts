import type { ListContext, ListField, ListState } from "@nextrole/shared";
import type { ListChange } from "./use-list-state";

export interface ListControls {
  fields: readonly ListField[];
  state: ListState;
  onChange: (change: ListChange) => void;
  context: ListContext;
}

export interface PanelPickerProps extends ListControls {
  touch: boolean;
  close: () => void;
}
