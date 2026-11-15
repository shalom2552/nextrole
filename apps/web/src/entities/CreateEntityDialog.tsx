import { emptyEntityValues, type ResolvedEntityType } from "@jobtracker/shared";
import { useNavigate } from "@tanstack/react-router";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogViewBody, ResponsiveDialog, useDialogDraft, useDialogView } from "../components/ResponsiveDialog";
import { useCreateEntity } from "./api";
import { EntityFields, useEntityDraft } from "./EntityFields";
import { listPath, newPath, newLabel } from "./paths";
import { errorMessage } from "../api/client";
import { ErrorText } from "../components/ErrorText";

interface CreateEntityDialogProps {
  type: ResolvedEntityType;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateEntityDialog({ type, open, onOpenChange }: CreateEntityDialogProps) {
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={newLabel(type)}>
      <CreateEntityView type={type} />
    </ResponsiveDialog>
  );
}

function CreateEntityView({ type }: { type: ResolvedEntityType }) {
  const fields = type.fields.filter(
    (field) => !field.custom && field.quickCreate !== false && (field.key === type.titleField || field.kind === "singleOption" || field.kind === "multiOption"),
  );
  const [empty] = useState(() => emptyEntityValues(type));
  const draft = useEntityDraft(type, fields, empty);
  const create = useCreateEntity(type);
  const view = useDialogView();
  useDialogDraft(draft.dirty);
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
      setError(errorMessage(failure, "Couldn't create it."));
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
            Open full page
          </Button>
          <Button type="submit" form={formId} disabled={create.isPending}>
            {create.isPending ? "Creating…" : "Create"}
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
        <EntityFields type={type} fields={fields} values={draft.shown} errors={draft.errors} onChange={draft.edit} />
        {error && <ErrorText>{error}</ErrorText>}
      </form>
    </DialogViewBody>
  );
}
