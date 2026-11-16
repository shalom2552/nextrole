import type { ListContext, ListField, ListState } from "@jobtracker/shared";
import type { ListChange } from "./use-list-state";

// A control that needs more of the list (Filter's option lists) gets it here, not as a prop of its own.
export interface ListControls {
  fields: readonly ListField[];
  state: ListState;
  onChange: (change: ListChange) => void;
  context: ListContext;
}

// A picker the Display panel opens in its place; `close` goes back to the panel.
export interface PanelPickerProps extends ListControls {
  touch: boolean;
  close: () => void;
}
