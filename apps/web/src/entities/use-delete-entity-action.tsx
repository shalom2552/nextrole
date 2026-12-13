import { copy, type EntityRecord, type EntityType, entityTypeOf, idsOf, linkableTypeOf, readRecordLinks } from "@nextrole/shared";
import { useRouter } from "@tanstack/react-router";
import { Trash2Icon } from "lucide-react";
import type { ReactNode } from "react";
import type { Action } from "../components/Actions";
import { backOr, cameFrom, returnTo } from "../components/history-trail";
import { fetchEntityReferences, useDeleteEntity } from "./api";
import { listPath, recordPath } from "./paths";
import { useDeleteConfirm } from "./use-delete-confirm";

export function useDeleteEntityAction(type: EntityType, record: EntityRecord, oneLine: string): { action: Action; confirm: ReactNode } {
  const router = useRouter();
  const remove = useDeleteEntity(type, {
    errorToast: copy.records.delete.error(oneLine),
    onDeleted: () => {
      const from = cameFrom(router, linkedPaths(type, record));
      return from ? backOr(router, true, { to: from, ignoreBlocker: true }) : returnTo(router, listPath(type), { replace: true, ignoreBlocker: true });
    },
  });
  const { start, checking, dialog } = useDeleteConfirm({
    references: () => fetchEntityReferences(type, record.id),
    alwaysAsk: false,
    count: 1,
    subject: record.id,
    title: copy.records.delete.confirmTitle(oneLine),
    confirmLabel: copy.common.delete,
    failed: copy.records.delete.error(oneLine),
    deleteNow: () => remove.mutate(record.id),
  });

  const action: Action = {
    label: copy.records.delete.action(type.labels),
    icon: Trash2Icon,
    variant: "destructive",
    disabled: checking || remove.isPending,
    onClick: start,
  };

  return { action, confirm: dialog };
}

function linkedPaths(type: EntityType, record: EntityRecord): string[] {
  return type.fields.flatMap((field) => {
    const value = record.values[field.key];
    if (field.kind === "recordLinks") {
      return readRecordLinks(value).flatMap((link) => {
        const target = linkableTypeOf(link.type);
        return target ? [recordPath(target, link.id)] : [];
      });
    }
    const target = field.kind === "relation" ? entityTypeOf(field.target) : undefined;
    return target ? idsOf(value).map((id) => recordPath(target, id)) : [];
  });
}
