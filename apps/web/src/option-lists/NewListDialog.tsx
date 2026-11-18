import { maxListTitleLength, parseListTitle } from "@nextrole/shared";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { DialogViewBody, ResponsiveDialog, useDialogDraft, useDialogView } from "../components/ResponsiveDialog";
import { RowGroup } from "../components/RowGroup";
import { SettingRow } from "../components/SettingRow";
import { useCreateList } from "./api";
import { errorMessage } from "../api/client";
import { ErrorText } from "../components/ErrorText";

interface NewListDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: (id: string) => void;
  initialName?: string;
}

export function NewListDialog({ open, onClose, onCreated, initialName }: NewListDialogProps) {
  return (
    <ResponsiveDialog open={open} onOpenChange={(next) => !next && onClose()} title="New list">
      <NewListView onCreated={onCreated} initialName={initialName} />
    </ResponsiveDialog>
  );
}

function NewListView({ onCreated, initialName = "" }: Pick<NewListDialogProps, "onCreated" | "initialName">) {
  const create = useCreateList();
  const view = useDialogView();
  const formId = useId();
  const nameId = useId();
  const errorId = useId();
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);
  useDialogDraft(name !== initialName);

  async function submit() {
    const checked = parseListTitle(name);
    if (!checked.ok) return setError(checked.message);
    try {
      const { data } = await create.mutateAsync({ title: checked.value });
      view.close();
      onCreated(data.id);
    } catch (failure) {
      setError(errorMessage(failure, "Couldn't create list."));
    }
  }

  return (
    <DialogViewBody
      footer={
        <>
          <Button type="button" variant="outline" onClick={view.close}>
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={create.isPending}>
            {create.isPending ? "Creating…" : "Create list"}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <RowGroup>
          <SettingRow label="Name" htmlFor={nameId} grow>
            <LineInput
              id={nameId}
              {...nativeInput.text}
              name={inputName("lists", "new-list")}
              autoFocus
              maxLength={maxListTitleLength}
              value={name}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              className="text-right"
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
            />
            {error && (
              <ErrorText id={errorId} className="mt-label">{error}</ErrorText>
            )}
          </SettingRow>
        </RowGroup>
      </form>
    </DialogViewBody>
  );
}
