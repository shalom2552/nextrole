import { copy, type EntityRecord, type EntityType, isArchived } from "@nextrole/shared";
import { ArchiveIcon, ArchiveRestoreIcon } from "lucide-react";
import type { Action } from "../components/Actions";
import { focusLost } from "@/lib/focus-lost";
import { focusFirst } from "../components/return-focus";
import { useArchiveEntity } from "./api";
import { recordMenuSelector } from "./EntityRecordView";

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
    restore: () =>
      restore.mutate(target, {
        onSuccess: () => {
          if (focusLost()) focusFirst([document.querySelector(recordMenuSelector)]);
        },
      }),
    restoring: restore.isPending,
  };
}
