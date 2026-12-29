import { copy, type ParseResult } from "@nextrole/shared";
import { type ReactNode, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { ApiError, failureMessage } from "../api/client";
import { ErrorText } from "../components/ErrorText";
import { LineInput } from "../components/LineInput";
import { nativeInput } from "../components/native-input";
import { DialogViewBody, useDialogDraft, useDialogView } from "../components/ResponsiveDialog";
import { RowGroup } from "../components/RowGroup";
import { SettingRow } from "../components/SettingRow";

interface NameFormViewProps<Input, Data> {
  inputName: string;
  maxLength: number;
  initialName?: string;
  changed?: boolean;
  words: { submit: string; submitting: string; error: string };
  check: (name: string) => ParseResult<Input>;
  write: { isPending: boolean; mutateAsync: (input: Input) => Promise<{ data: Data }> };
  onDone: (data: Data) => void;
  children?: (clearError: () => void) => ReactNode;
}

export function NameFormView<Input, Data>({ inputName, maxLength, initialName = "", changed = false, words, check, write, onDone, children }: NameFormViewProps<Input, Data>) {
  const view = useDialogView();
  const formId = useId();
  const nameId = useId();
  const errorId = useId();
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);
  const clearError = () => setError(null);
  useDialogDraft(changed || name !== initialName);

  async function submit() {
    if (write.isPending) return;
    const checked = check(name);
    if (!checked.ok) return setError(checked.message);
    try {
      const { data } = await write.mutateAsync(checked.value);
      view.close();
      onDone(data);
    } catch (failure) {
      setError(failure instanceof ApiError && failure.status === 409 ? failure.message : failureMessage(failure, words.error));
    }
  }

  return (
    <DialogViewBody
      footer={
        <>
          <Button type="button" variant="outline" onClick={view.close}>
            {copy.common.cancel}
          </Button>
          <Button type="submit" form={formId} disabled={write.isPending}>
            {write.isPending ? words.submitting : words.submit}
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
              name={inputName}
              autoFocus
              maxLength={maxLength}
              value={name}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              onChange={(event) => {
                setName(event.target.value);
                clearError();
              }}
            />
            {error && (
              <ErrorText id={errorId} className="mt-label">
                {error}
              </ErrorText>
            )}
          </SettingRow>
          {children?.(clearError)}
        </RowGroup>
      </form>
    </DialogViewBody>
  );
}
