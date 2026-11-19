import { countText, type EntityRecord, type EntityReferences, type EntityType, entityTypeOf, usageText } from "@nextrole/shared";
import { useRouter } from "@tanstack/react-router";
import { Trash2Icon } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { Action } from "../components/Actions";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { returnTo } from "../components/history-trail";
import { fetchEntityReferences, useDeleteEntity } from "./api";
import { listPath } from "./paths";
import { showErrorToast } from "../undo/undo";
import { useRecordIdentity } from "./use-record-identity";

export function useDeleteEntityAction(type: EntityType, record: EntityRecord): { action: Action; confirm: ReactNode } {
  const router = useRouter();
  // The gone record leaves history too: back to the list it was opened from, or else the list takes its entry.
  const remove = useDeleteEntity(type, () => returnTo(router, listPath(type), { replace: true, ignoreBlocker: true }));
  const [references, setReferences] = useState<EntityReferences>({ removedFrom: 0, deleted: [] });
  const [asking, setAsking] = useState(false);
  const [checking, setChecking] = useState(false);
  const recordIdentity = useRecordIdentity();

  function deleteNow() {
    remove.mutate(record.id);
  }

  async function start() {
    setChecking(true);
    try {
      const found = await fetchEntityReferences(type, record.id);
      if (found.removedFrom === 0 && found.deleted.every(({ count }) => count === 0)) return deleteNow();
      setReferences(found);
      setAsking(true);
    } catch (error) {
      showErrorToast(error, "Couldn't delete it.");
    } finally {
      setChecking(false);
    }
  }

  const action: Action = {
    label: `Delete ${type.labels.singular.toLowerCase()}`,
    icon: Trash2Icon,
    variant: "destructive",
    disabled: checking || remove.isPending,
    onClick: start,
  };

  const confirm = (
    <ConfirmDialog
      open={asking}
      title={`Delete “${recordIdentity(type, record).oneLine}”?`}
      body={lossText(references)}
      confirmLabel="Delete"
      onConfirm={() => {
        setAsking(false);
        deleteNow();
      }}
      onCancel={() => setAsking(false)}
    />
  );

  return { action, confirm };
}

const and = new Intl.ListFormat("en-US", { type: "conjunction" });

function lossText({ removedFrom, deleted }: EntityReferences): string {
  const going = deleted
    .filter(({ count }) => count > 0)
    .map(({ type, count }) => {
      const labels = entityTypeOf(type)?.labels ?? { singular: "record", plural: "records" };
      // "Its application", not "Its 1 application".
      return count === 1 ? labels.singular.toLowerCase() : countText(count, labels);
    });
  const sentences = [
    going.length > 0 && `Its ${and.format(going)} will be deleted too.`,
    removedFrom > 0 && `It will also be removed from ${usageText(removedFrom)}.`,
  ];
  return sentences.filter(Boolean).join(" ");
}
