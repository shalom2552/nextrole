import { copy, taskType } from "@nextrole/shared";
import { PlusIcon } from "lucide-react";
import { errorMessage } from "../api/client";
import { ErrorText } from "../components/ErrorText";
import { LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { useAddLine } from "../components/use-add-line";
import { useCreateEntity } from "../entities/api";

const label = copy.records.tasks.add;

export function AddTaskRow() {
  const { mutateAsync } = useCreateEntity(taskType);
  const { error, errorId, input } = useAddLine((typed) =>
    mutateAsync({ [taskType.titleField]: typed.trim() }).then(
      () => null,
      (failure: unknown) => errorMessage(failure),
    ),
  );

  return (
    <div data-slot="add-task" className="border-b px-edge py-stacked-y">
      <div className="flex items-center gap-lead-title ps-button-hit">
        <span aria-hidden className="flex w-row-lead shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-icon">
          <PlusIcon />
        </span>
        <div data-slot="inline-field" className="min-w-0 flex-1">
          <LineInput {...nativeInput.text} {...input} name={inputName(taskType.slug, "add")} aria-label={label} placeholder={label} className="-ms-input-text" />
        </div>
      </div>
      {error && (
        <ErrorText id={errorId} className="ps-add-title">
          {error}
        </ErrorText>
      )}
    </div>
  );
}
