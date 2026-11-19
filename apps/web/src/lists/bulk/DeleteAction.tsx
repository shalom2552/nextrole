import { copy } from "@nextrole/shared";
import { Trash2Icon } from "lucide-react";
import { fetchBulkReferences, useBulkDeleteEntities } from "../../entities/api";
import { useDeleteConfirm } from "../../entities/use-delete-confirm";
import { useRecordIdentity } from "../../entities/use-record-identity";
import { showErrorToast } from "../../undo/undo";
import { BulkButton } from "./BulkBar";
import type { BulkAction, BulkActionProps } from "./registry";

const failed = copy.lists.bulk.deleteError;

function DeleteControl({ type, records, done }: BulkActionProps) {
  const remove = useBulkDeleteEntities(type);
  const identify = useRecordIdentity();
  const count = records.length;
  // Unnamed only while the lists a name reads are loading.
  const name = count === 1 && records[0] ? identify?.(type, records[0]).oneLine : undefined;
  const ids = records.map((record) => record.id);
  const { start, checking, dialog } = useDeleteConfirm({
    references: () => fetchBulkReferences(type, ids),
    alwaysAsk: true,
    count,
    subject: ids.join(),
    title: name ? copy.lists.bulk.deleteTitleOne(name) : copy.lists.bulk.deleteTitleMany(count, type.labels),
    confirmLabel: name ? copy.lists.bulk.delete : copy.lists.bulk.deleteButtonMany(count),
    failed,
    deleteNow: () => {
      remove.mutateAsync(ids).then(done, (error: unknown) => showErrorToast(error, failed));
    },
  });

  return (
    <>
      <BulkButton label={copy.lists.bulk.delete} icon={Trash2Icon} destructive busy={checking || remove.isPending} onClick={start} />
      {dialog}
    </>
  );
}

export const deleteAction: BulkAction = { key: "delete", Control: DeleteControl };
