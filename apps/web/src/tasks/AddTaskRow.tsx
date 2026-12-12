import { copy, type EntityValues, type Said, taskType } from "@nextrole/shared";
import { PlusIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { errorMessage } from "../api/client";
import { ErrorText } from "../components/ErrorText";
import { LineInput } from "../components/LineInput";
import { inputName, nativeInput } from "../components/native-input";
import { useAddLine } from "../components/use-add-line";
import { useCreateEntity } from "../entities/api";
import { useAddedHere } from "../lists/kept-places";

const label = copy.records.tasks.add;
const shownInPlace: Said = { kind: "saved" };

export function useAddTask(values?: EntityValues) {
  const { mutateAsync } = useCreateEntity(taskType, shownInPlace);
  const added = useAddedHere();
  return useAddLine((typed) =>
    mutateAsync({ ...values, [taskType.titleField]: typed.trim() }).then(
      (written) => {
        added?.(written.data.id);
        return null;
      },
      (failure: unknown) => errorMessage(failure),
    ),
  );
}

export function AddTaskRow({ values, inCard = false }: { values?: EntityValues; inCard?: boolean }) {
  const { error, errorId, input } = useAddTask(values);

  return (
    <div data-slot="add-task" className={cn("border-b last:border-b-0", inCard ? "px-card py-linked-row-y" : "px-edge py-stacked-y")}>
      <div className={cn("grid grid-cols-[auto_minmax(0,1fr)] items-center", inCard ? "gap-x-linked-row" : "gap-x-lead-title")}>
        <span aria-hidden className={cn("flex shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-icon", inCard ? "w-avatar" : "w-row-lead")}>
          <PlusIcon />
        </span>
        <div data-slot="inline-field" className="min-w-0">
          <LineInput {...nativeInput.text} {...input} name={inputName(taskType.slug, "add")} aria-label={label} placeholder={label} className="-ms-input-text" />
        </div>
        {error && (
          <ErrorText id={errorId} className="col-start-2">
            {error}
          </ErrorText>
        )}
      </div>
    </div>
  );
}
