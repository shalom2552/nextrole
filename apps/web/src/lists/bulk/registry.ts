import type { EntityParts, EntityRecord, EntitySlug, ResolvedEntityType } from "@nextrole/shared";
import type { ComponentType } from "react";

export interface BulkActionProps {
  type: ResolvedEntityType;
  // The picked records, in the order shown.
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
export const bulkActions: EntityParts<readonly BulkAction[]> = {
  organizations: [],
  contacts: [],
  applications: [],
};

// After each type's own actions, on every type. Delete stays last.
export const commonBulkActions: readonly BulkAction[] = [];

export function bulkActionsOf(type: ResolvedEntityType): readonly BulkAction[] {
  return [...(bulkActions[type.slug as EntitySlug] ?? []), ...commonBulkActions].filter((action) => action.available?.(type) ?? true);
}
