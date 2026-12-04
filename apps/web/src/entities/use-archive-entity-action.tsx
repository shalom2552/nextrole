import { copy, type EntityRecord, type EntityType, isArchived } from "@nextrole/shared";
import { ArchiveIcon, ArchiveRestoreIcon } from "lucide-react";
import type { Action } from "../components/Actions";
import { useArchiveEntity } from "./api";

export function useArchiveEntityAction(type: EntityType, record: EntityRecord, oneLine: string): { action: Action; restore: () => void; restoring: boolean } {
  const archived = isArchived(record);
  const archive = useArchiveEntity(type, true);
  const restore = useArchiveEntity(type, false);
  const write = archived ? restore : archive;
  const target = { id: record.id, name: oneLine };
  return {
    action: {
      label: archived ? copy.records.archiving.restore(type.labels) : copy.records.archiving.archive(type.labels),
      icon: archived ? ArchiveRestoreIcon : ArchiveIcon,
      disabled: write.isPending,
      onClick: () => write.mutate(target),
    },
    restore: () => restore.mutate(target),
    restoring: restore.isPending,
  };
}
