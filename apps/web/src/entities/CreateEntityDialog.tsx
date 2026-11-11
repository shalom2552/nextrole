import { type EntityType, emptyEntityValues } from "@jobtracker/shared";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCreateEntity } from "./api";
import { EntityFields, useEntityDraft } from "./EntityFields";
import { listPath, newPath } from "./paths";

interface CreateEntityDialogProps {
  type: EntityType;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

// A quick create: the title and option fields here, every field on the full form.
export function CreateEntityDialog({ type, open, onOpenChange }: CreateEntityDialogProps) {
  const title = `New ${type.labels.singular}`;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        {open && <CreateForm type={type} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function CreateForm({ type, onDone }: { type: EntityType; onDone: () => void }) {
  const fields = type.fields.filter(
    (field) => field.key === type.titleField || field.kind === "singleOption" || field.kind === "multiOption",
  );
  const empty = emptyEntityValues(type);
  const draft = useEntityDraft(type, fields, empty);
  const create = useCreateEntity(type);
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const payload = draft.check(draft.shown, "create");
    if (!payload) return;
    setError(null);
    try {
      await create.mutateAsync(payload);
      onDone();
      navigate({ to: listPath(type) });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not create it.");
    }
  }

  function fullForm() {
    onDone();
    navigate({ to: newPath(type), state: (state) => ({ ...state, entityDraft: draft.changed }) });
  }

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <EntityFields fields={fields} values={draft.shown} errors={draft.errors} onChange={draft.edit} />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={fullForm}>
          Full form
        </Button>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? "Creating..." : "Create"}
        </Button>
      </DialogFooter>
    </form>
  );
}
