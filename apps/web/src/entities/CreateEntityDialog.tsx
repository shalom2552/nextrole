import { type EntityType, emptyEntityValues } from "@jobtracker/shared";
import { useNavigate } from "@tanstack/react-router";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogViewBody, ResponsiveDialog, useDialogView } from "../components/ResponsiveDialog";
import { useCreateEntity } from "./api";
import { EntityFields, useEntityDraft } from "./EntityFields";
import { listPath, newPath, newLabel } from "./paths";

interface CreateEntityDialogProps {
  type: EntityType;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

// A quick create: the title and option fields here, every field on the full form.
export function CreateEntityDialog({ type, open, onOpenChange }: CreateEntityDialogProps) {
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={newLabel(type)}>
      <CreateEntityView type={type} />
    </ResponsiveDialog>
  );
}

function CreateEntityView({ type }: { type: EntityType }) {
  const fields = type.fields.filter(
    (field) => field.key === type.titleField || field.kind === "singleOption" || field.kind === "multiOption",
  );
  const [empty] = useState(() => emptyEntityValues(type));
  const draft = useEntityDraft(type, fields, empty);
  const create = useCreateEntity(type);
  const view = useDialogView();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const formId = useId();

  async function submit() {
    const payload = draft.check(draft.shown);
    if (!payload) return;
    setError(null);
    try {
      await create.mutateAsync(payload);
      view.close();
      navigate({ to: listPath(type) });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not create it.");
    }
  }

  function fullForm() {
    view.close();
    navigate({ to: newPath(type), state: (state) => ({ ...state, entityDraft: draft.changed }) });
  }

  return (
    <DialogViewBody
      footer={
        <>
          <Button type="button" variant="outline" onClick={fullForm}>
            Full form
          </Button>
          <Button type="submit" form={formId} disabled={create.isPending}>
            {create.isPending ? "Creating..." : "Create"}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        autoComplete="off"
        className="flex flex-col gap-fields"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <EntityFields type={type} fields={fields} values={draft.shown} errors={draft.errors} onChange={draft.edit} columns={1} />
        {error && <p className="text-body text-destructive">{error}</p>}
      </form>
    </DialogViewBody>
  );
}
