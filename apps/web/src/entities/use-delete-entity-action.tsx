import { copy, type EntityRecord, type EntitySlug, type EntityType } from "@nextrole/shared";
import { useRouter } from "@tanstack/react-router";
import { Trash2Icon } from "lucide-react";
import { type ReactNode, useRef } from "react";
import type { Action } from "../components/Actions";
import { backOr, cameFrom, returnTo } from "../components/history-trail";
import { fetchEntityReferences, useDeleteEntity } from "./api";
import { listPath, recordPath } from "./paths";
import { useDeleteConfirm } from "./use-delete-confirm";

const recordOf = (path: string, slug: EntitySlug) => {
  const [, first, id, ...rest] = path.split("/");
  return first === slug && id !== undefined && id !== "new" && rest.length === 0;
};

export function useDeleteEntityAction(type: EntityType, record: EntityRecord, oneLine: string): { action: Action; confirm: ReactNode } {
  const router = useRouter();
  const goneWith = useRef<readonly EntitySlug[]>([]);
  const remove = useDeleteEntity(type, {
    errorToast: copy.records.delete.error(oneLine),
    onDeleted: () => {
      const from = cameFrom(router);
      const gone = from === recordPath(type, record.id) || goneWith.current.some((slug) => from !== undefined && recordOf(from, slug));
      return from && !gone ? backOr(router, true, { to: from, ignoreBlocker: true }) : returnTo(router, listPath(type), { replace: true, ignoreBlocker: true });
    },
  });
  const { start, checking, dialog } = useDeleteConfirm({
    references: async () => {
      const answer = await fetchEntityReferences(type, record.id);
      goneWith.current = answer.deleted.map(({ type: slug }) => slug);
      return answer;
    },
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
