import { copy, maxListTitleLength, parseListTitle } from "@nextrole/shared";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { DialogViewBody, ResponsiveDialog, useDialogDraft, useDialogView } from "../components/ResponsiveDialog";
import { RowGroup } from "../components/RowGroup";
import { SettingRow } from "../components/SettingRow";
import { useCreateList } from "./api";
import { ApiError, failureMessage } from "../api/client";
import { ErrorText } from "../components/ErrorText";

const text = copy.optionLists.newList;

interface NewListDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: (id: string) => void;
  initialName?: string;
}

export function NewListDialog({ open, onClose, onCreated, initialName }: NewListDialogProps) {
  return (
    <ResponsiveDialog open={open} onOpenChange={(next) => !next && onClose()} title={text.title} description={text.description}>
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
      // A taken name is the name's own error; anything else says the add failed, then why.
      setError(failure instanceof ApiError && failure.status === 409 ? failure.message : failureMessage(failure, text.error));
    }
  }

  return (
    <DialogViewBody
      footer={
        <>
          <Button type="button" variant="outline" onClick={view.close}>
            {copy.common.cancel}
          </Button>
          <Button type="submit" form={formId} disabled={create.isPending}>
            {create.isPending ? text.creating : text.createButton}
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
          <SettingRow label={copy.optionLists.name} htmlFor={nameId} grow>
            <LineInput
              id={nameId}
              {...nativeInput.text}
              name={inputName("lists", "new-list")}
              autoFocus
              maxLength={maxListTitleLength}
              value={name}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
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
