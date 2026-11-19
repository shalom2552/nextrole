import type { EntityParts, EntityRecord, EntitySlug, ResolvedEntityType } from "@nextrole/shared";
import type { ComponentType } from "react";
import { deleteAction } from "./DeleteAction";
import { moveToStage, setField } from "./SetOptionAction";

export interface BulkActionProps {
  type: ResolvedEntityType;
  records: readonly EntityRecord[];
  // Once the action has gone through: clears the selection, and focus goes to Select all. A failed or cancelled action
  // does not call it, so the selection stays for another try.
  done: () => void;
}

export interface BulkAction {
  key: string;
  available?: (type: ResolvedEntityType) => boolean;
  // Its trigger is a `BulkButton` (`BulkBar.tsx`).
  Control: ComponentType<BulkActionProps>;
}

// Kept out of `webEntityParts`: parts.tsx imports the list page, which imports the list, and the bar reads this.
const bulkActions: EntityParts<readonly BulkAction[]> = {
  organizations: [],
  contacts: [],
  applications: [moveToStage],
};

// Delete last, so the one destructive action ends the bar.
const commonBulkActions: readonly BulkAction[] = [setField, deleteAction];

export function bulkActionsOf(type: ResolvedEntityType): readonly BulkAction[] {
  return [...(bulkActions[type.slug as EntitySlug] ?? []), ...commonBulkActions].filter((action) => action.available?.(type) ?? true);
}
