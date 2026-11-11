import { type EntityRecord, type EntityType, entityTitle, usageText } from "@jobtracker/shared";
import { useNavigate } from "@tanstack/react-router";
import { Trash2Icon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { fetchEntityReferences, useDeleteEntity } from "./api";
import { listPath } from "./paths";

// Deletes at once with an undo toast; asks first only when other records point at it (decisions D15).
export function DeleteEntityButton({ type, record }: { type: EntityType; record: EntityRecord }) {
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

  return (
    <>
      <Button size="sm" variant="outline" disabled={checking || remove.isPending} onClick={start}>
        <Trash2Icon />
        Delete
      </Button>
      <AlertDialog open={references !== null} onOpenChange={(open) => !open && setReferences(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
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
    </>
  );
}
