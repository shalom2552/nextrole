import { type EntityRecord, type EntityType, entityTitle, usageText } from "@jobtracker/shared";
import { useNavigate } from "@tanstack/react-router";
import { Trash2Icon } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { Action } from "../components/Actions";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { fetchEntityReferences, useDeleteEntity } from "./api";
import { listPath } from "./paths";
import { showErrorToast } from "../undo/undo";

export function useDeleteEntityAction(type: EntityType, record: EntityRecord): { action: Action; confirm: ReactNode } {
  const navigate = useNavigate();
  const remove = useDeleteEntity(type, () => navigate({ to: listPath(type), ignoreBlocker: true }));
  const [references, setReferences] = useState(0);
  const [asking, setAsking] = useState(false);
  const [checking, setChecking] = useState(false);

  function deleteNow() {
    remove.mutate(record.id);
  }

  async function start() {
    setChecking(true);
    try {
      const count = await fetchEntityReferences(type, record.id);
      if (count === 0) return deleteNow();
      setReferences(count);
      setAsking(true);
    } catch (error) {
      showErrorToast(error, "Couldn't delete it.");
    } finally {
      setChecking(false);
    }
  }

  const action: Action = {
    label: "Delete",
    icon: Trash2Icon,
    variant: "destructive",
    disabled: checking || remove.isPending,
    onClick: start,
  };

  const confirm = (
    <ConfirmDialog
      open={asking}
      title={`Delete “${entityTitle(type, record.values)}”?`}
      body={`It will also be removed from ${usageText(references)}.`}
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
