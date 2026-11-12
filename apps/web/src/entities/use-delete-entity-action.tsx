import { type EntityRecord, type EntityType, entityTitle, usageText } from "@jobtracker/shared";
import { useNavigate } from "@tanstack/react-router";
import { Trash2Icon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { Action } from "../components/Actions";
import { fetchEntityReferences, useDeleteEntity } from "./api";
import { listPath } from "./paths";

// The record's Delete action: deletes at once with an undo toast, asking first only when other records point at it.
// `confirm` is the question, rendered anywhere on the page.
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
      const count = await fetchEntityReferences(type, record.id);
      if (count > 0) setReferences(count);
      else deleteNow();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete it.");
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
    <AlertDialog open={references !== null} onOpenChange={(open) => !open && setReferences(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogMedia>
            <Trash2Icon />
          </AlertDialogMedia>
          <AlertDialogTitle>Delete "{entityTitle(type, record.values)}"?</AlertDialogTitle>
          <AlertDialogDescription>{usageText(references ?? 0)} point at it and will change with it.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={deleteNow}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { action, confirm };
}
