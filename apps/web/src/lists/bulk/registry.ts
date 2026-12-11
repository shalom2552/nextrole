import type { EntityParts, EntityRecord, EntitySlug, ResolvedEntityType } from "@nextrole/shared";
import type { LucideIcon } from "lucide-react";
import type { ComponentType } from "react";
import { archiveAction, restoreAction } from "./ArchiveAction";
import { deleteAction } from "./DeleteAction";
import { markDoneAction, markOpenAction } from "../../tasks/TickAction";
import { moveToStage, setField } from "./SetOptionAction";

export interface BulkLaunch {
  at: HTMLElement | null;
  open: boolean;
  close: () => void;
}

export interface BulkActionProps {
  type: ResolvedEntityType;
  records: readonly EntityRecord[];
  done: () => void;
  launch?: BulkLaunch;
}

export interface BulkAction {
  key: string;
  label: string;
  icon: LucideIcon;
  destructive?: boolean;
  available?: (type: ResolvedEntityType) => boolean;
  offered?: (records: readonly EntityRecord[], type: ResolvedEntityType) => boolean;
  Control: ComponentType<BulkActionProps>;
}

const bulkActions: EntityParts<readonly BulkAction[]> = {
  organizations: [],
  contacts: [],
  applications: [moveToStage],
  interactions: [],
  notes: [],
  blocks: [],
  tasks: [markDoneAction, markOpenAction],
};

const commonBulkActions: readonly BulkAction[] = [setField, archiveAction, restoreAction, deleteAction];

export function bulkActionsOf(type: ResolvedEntityType): readonly BulkAction[] {
  return [...(bulkActions[type.slug as EntitySlug] ?? []), ...commonBulkActions].filter((action) => action.available?.(type) ?? true);
}
