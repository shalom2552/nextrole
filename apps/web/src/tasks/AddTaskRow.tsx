import { copy, type EntityValues, type Said, taskType } from "@nextrole/shared";
import { PlusIcon } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useRef, useState } from "react";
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

interface PendingTask {
  key: number;
  title: string;
}

export function useAddTask(values?: EntityValues) {
  const keepAdded = useAddedHere();
  const { mutateAsync } = useCreateEntity(taskType, shownInPlace, { waitsForRefetch: keepAdded === null });
  const [pending, setPending] = useState<readonly PendingTask[]>([]);
  const nextKey = useRef(0);
  const line = useAddLine((typed) => {
    const title = typed.trim();
    nextKey.current += 1;
    const key = nextKey.current;
    setPending((was) => [...was, { key, title }]);
    return mutateAsync({ ...values, [taskType.titleField]: title })
      .then(
        (written) => {
          keepAdded?.(written.data.id);
          return null;
        },
        (failure: unknown) => errorMessage(failure),
      )
      .finally(() => setPending((was) => was.filter((each) => each.key !== key)));
  });
  return { ...line, pending };
}

export function PendingTasks({ pending, className }: { pending: readonly PendingTask[]; className?: string }) {
  if (pending.length === 0) return null;
  return (
    <ul aria-busy="true" className={cn("flex min-w-0 flex-col", className)}>
      {pending.map((task) => (
        <li key={task.key} data-slot="pending-task" className="truncate text-faint">
          {task.title}
        </li>
      ))}
    </ul>
  );
}

interface AddTaskRowProps {
  values?: EntityValues;
  inCard?: boolean;
  ruled?: boolean;
  empty?: ReactNode;
  onClose?: (refocus: boolean) => void;
}

export function AddTaskRow({ values, inCard = false, ruled = true, empty, onClose }: AddTaskRowProps) {
  const { error, errorId, input, pending } = useAddTask(values);
  const closing = onClose && {
    autoFocus: true,
    onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => {
      void input.onKeyDown(event);
      if (event.key === "Escape" && pending.length === 0) onClose(true);
    },
    onBlur: () => input.value.trim() === "" && pending.length === 0 && onClose(false),
  };

  return (
    <>
      {pending.length === 0 && empty}
      <div data-slot="add-task" className={cn(ruled && "border-b last:border-b-0", inCard ? "px-card py-linked-row-y" : "px-edge py-stacked-y")}>
        <div className={cn("grid grid-cols-[auto_minmax(0,1fr)] items-center", inCard ? "gap-x-linked-row" : "gap-x-lead-title")}>
          <span aria-hidden className={cn("flex shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-icon", inCard ? "w-avatar" : "w-row-lead")}>
            <PlusIcon />
          </span>
          <div data-slot="inline-field" className="min-w-0">
            <LineInput {...nativeInput.text} {...input} {...closing} name={inputName(taskType.slug, "add")} aria-label={label} placeholder={label} className="-ms-input-text" />
          </div>
          {error && (
            <ErrorText id={errorId} className="col-start-2">
              {error}
            </ErrorText>
          )}
          <PendingTasks pending={pending} className="col-start-2 text-body" />
        </div>
      </div>
    </>
  );
}
