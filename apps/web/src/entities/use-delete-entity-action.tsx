import { type EntityRecord, type EntityType, entityTitle, usageText } from "@jobtracker/shared";
import { useNavigate } from "@tanstack/react-router";
import { Trash2Icon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import type { Action } from "../components/Actions";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { fetchEntityReferences, useDeleteEntity } from "./api";
import { listPath } from "./paths";
import { errorMessage } from "../api/client";

export function useDeleteEntityAction(type: EntityType, record: EntityRecord): { action: Action; confirm: ReactNode } {
  const navigate = useNavigate();
  const remove = useDeleteEntity(type, () => navigate({ to: listPath(type) }));
  const [references, setReferences] = useState(0);
  const [asking, setAsking] = useState(false);
  const [checking, setChecking] = useState(false);

  function deleteNow() {
    remove.mutate(record.id, { onError: (error) => toast.error(error.message) });
  }

  async function start() {
    setChecking(true);
    try {
      const count = await fetchEntityReferences(type, record.id);
      if (count === 0) return deleteNow();
      setReferences(count);
      setAsking(true);
    } catch (error) {
      toast.error(errorMessage(error, "Couldn't delete it."));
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
      body={`${usageText(references)} point at it and will change with it.`}
      confirmLabel="Delete"
      onConfirm={deleteNow}
      onCancel={() => setAsking(false)}
    />
  );

  return { action, confirm };
}
