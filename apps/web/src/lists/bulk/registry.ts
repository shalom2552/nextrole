import type { EntityParts, EntityRecord, EntitySlug, ResolvedEntityType } from "@nextrole/shared";
import type { ComponentType } from "react";
import { deleteAction } from "./DeleteAction";
import { moveToStage, setField } from "./SetOptionAction";

export interface BulkActionProps {
  type: ResolvedEntityType;
  records: readonly EntityRecord[];
  done: () => void;
}

export interface BulkAction {
  key: string;
  available?: (type: ResolvedEntityType) => boolean;
  Control: ComponentType<BulkActionProps>;
}

const bulkActions: EntityParts<readonly BulkAction[]> = {
  organizations: [],
  contacts: [],
  applications: [moveToStage],
  interactions: [],
  notes: [],
};

const commonBulkActions: readonly BulkAction[] = [setField, deleteAction];

export function bulkActionsOf(type: ResolvedEntityType): readonly BulkAction[] {
  return [...(bulkActions[type.slug as EntitySlug] ?? []), ...commonBulkActions].filter((action) => action.available?.(type) ?? true);
}
