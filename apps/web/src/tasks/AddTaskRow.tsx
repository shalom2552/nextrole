import { copy, type EntityValues, type Said, taskType } from "@nextrole/shared";
import { type KeyboardEvent, type ReactNode, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { errorMessage } from "../api/client";
import { AddLineRow } from "../components/AddLineRow";
import { inputName } from "../components/native-input";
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
  compact?: boolean;
  ruled?: boolean;
  empty?: ReactNode;
  onClose?: (refocus: boolean) => void;
}

export function AddTaskRow({ values, inCard = false, compact = false, ruled = true, empty, onClose }: AddTaskRowProps) {
  const { pending, ...line } = useAddTask(values);
  const closing = onClose && {
    autoFocus: true,
    onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => {
      void line.input.onKeyDown(event);
      if (event.key === "Escape" && pending.length === 0) onClose(true);
    },
    onBlur: () => line.input.value.trim() === "" && pending.length === 0 && onClose(false),
  };

  return (
    <>
      {pending.length === 0 && empty}
      <AddLineRow line={line} label={label} name={inputName(taskType.slug, "add")} slot="add-task" inCard={inCard} compact={compact} ruled={ruled} input={closing}>
        <PendingTasks pending={pending} className="col-start-2 pb-option-add-y text-body" />
      </AddLineRow>
    </>
  );
}
