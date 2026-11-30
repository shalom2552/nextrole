import { copy } from "@nextrole/shared";
import { Trash2Icon } from "lucide-react";
import { fetchBulkReferences, useBulkDeleteEntities } from "../../entities/api";
import { useDeleteConfirm } from "../../entities/use-delete-confirm";
import { useRecordIdentity } from "../../entities/use-record-identity";
import { showErrorToast } from "../../undo/undo";
import { BulkButton, useBulkStart } from "./BulkBar";
import type { BulkAction, BulkActionProps } from "./registry";

function DeleteControl({ type, records, done, launch }: BulkActionProps) {
  const remove = useBulkDeleteEntities(type);
  const identify = useRecordIdentity();
  const count = records.length;
  const failed = copy.lists.bulk.deleteError(count, type.labels);
  const name = count === 1 && records[0] ? identify?.(type, records[0]).oneLine : undefined;
  const ids = records.map((record) => record.id);
  const { start, checking, dialog } = useDeleteConfirm({
    references: () => fetchBulkReferences(type, ids),
    alwaysAsk: true,
    count,
    subject: ids.join(),
    title: name ? copy.lists.bulk.deleteTitleOne(name) : copy.lists.bulk.deleteTitleMany(count, type.labels),
    confirmLabel: copy.lists.bulk.delete,
    failed,
    deleteNow: () => {
      remove.mutateAsync(ids).then(done, (error: unknown) => showErrorToast(error, failed));
    },
  });

  useBulkStart(launch, start);

  return (
    <>
      {!launch && <BulkButton label={copy.lists.bulk.delete} icon={Trash2Icon} destructive busy={checking || remove.isPending} onClick={start} />}
      {dialog}
    </>
  );
}

export const deleteAction: BulkAction = { key: "delete", label: copy.lists.bulk.delete, icon: Trash2Icon, destructive: true, Control: DeleteControl };
