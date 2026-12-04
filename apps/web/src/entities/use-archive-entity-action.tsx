import { copy, type EntityRecord, type EntityType } from "@nextrole/shared";
import { ArchiveIcon, ArchiveRestoreIcon } from "lucide-react";
import type { Action } from "../components/Actions";
import { useArchiveEntity } from "./api";

export function useArchiveEntityAction(type: EntityType, record: EntityRecord, oneLine: string): { action: Action; restore: () => void; restoring: boolean } {
  const archived = record.archivedAt !== null;
  const archive = useArchiveEntity(type, true, oneLine);
  const restore = useArchiveEntity(type, false, oneLine);
  const write = archived ? restore : archive;
  return {
    action: {
      label: archived ? copy.records.delete.restore(type.labels) : copy.records.delete.archive(type.labels),
      icon: archived ? ArchiveRestoreIcon : ArchiveIcon,
      disabled: write.isPending,
      onClick: () => write.mutate(record.id),
    },
    restore: () => restore.mutate(record.id),
    restoring: restore.isPending,
  };
}
