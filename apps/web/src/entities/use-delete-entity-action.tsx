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
  const [references, setReferences] = useState<number | null>(null);
  const [checking, setChecking] = useState(false);

  function deleteNow() {
    remove.mutate(record.id, { onError: (error) => toast.error(error.message) });
  }

  async function start() {
    setChecking(true);
    try {
      setReferences(await fetchEntityReferences(type, record.id));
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
      open={references !== null}
      title={`Delete “${entityTitle(type, record.values)}”?`}
      body={references ? `${usageText(references)} point at it and will change with it.` : "You can undo it right after."}
      confirmLabel="Delete"
      onConfirm={deleteNow}
      onCancel={() => setReferences(null)}
    />
  );

  return { action, confirm };
}
