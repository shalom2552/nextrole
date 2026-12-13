import { copy, doneFieldsOf, doneNoun, type EntityRecord, type EntityType, movesOnDone, type ReminderState, readReminder } from "@nextrole/shared";
import { useCallback, useMemo, useRef, useState } from "react";
import { useUpdateEntity } from "../entities/api";
import { useMarkDone } from "../entities/use-mark-done";
import { showErrorToast } from "../undo/undo";

interface Pending {
  field: string;
  value: unknown;
  move: number;
  savedAt?: number;
}

const nothingPending: ReadonlyMap<string, Pending> = new Map();

export interface CardMoves {
  records: readonly EntityRecord[] | undefined;
  move: (record: EntityRecord, field: string, value: unknown, name: string) => void;
}

export function useCardMoves(type: EntityType, records: readonly EntityRecord[] | undefined, answeredAt?: number): CardMoves {
  const { mutateAsync: update } = useUpdateEntity(type);
  const markDone = useMarkDone(type);
  const [pending, setPending] = useState(nothingPending);
  const queues = useRef(new Map<string, Promise<boolean>>());
  const moves = useRef(0);
  const holds = answeredAt !== undefined;

  const marksDone = useCallback((field: string, value: unknown) => doneFieldsOf(type)?.state === field && value === ("done" satisfies ReminderState), [type]);

  const write = useCallback(
    (record: EntityRecord, field: string, value: unknown) => {
      const done = doneFieldsOf(type);
      if (done && marksDone(field, value)) return markDone({ id: record.id, reminder: readReminder(record.values[done.due]) });
      const kind = done?.state === field ? "reopened" : "moved";
      return update({ id: record.id, values: { [field]: value }, said: { kind, thing: kind === "reopened" ? doneNoun(type) : type.labels } });
    },
    [type, marksDone, markDone, update],
  );

  const move = useCallback(
    (record: EntityRecord, field: string, value: unknown, name: string) => {
      const { id } = record;
      const at = ++moves.current;
      const rolls = marksDone(field, value) && movesOnDone(type, record.values);
      if (!rolls) setPending((before) => new Map(before).set(id, { field, value, move: at }));
      const send = () =>
        write(record, field, value).then(
          () => true,
          (error: unknown) => {
            showErrorToast(error, copy.lists.kanban.moveError(name));
            return false;
          },
        );
      const sent = (queues.current.get(id) ?? Promise.resolve(true)).then(send);
      queues.current.set(id, sent);
      void sent.then((saved) => {
        if (queues.current.get(id) === sent) queues.current.delete(id);
        setPending((before) => {
          const entry = before.get(id);
          if (entry?.move !== at) return before;
          const after = new Map(before);
          if (saved && holds) after.set(id, { ...entry, savedAt: Date.now() });
          else after.delete(id);
          return after;
        });
      });
    },
    [write, holds, marksDone, type],
  );

  const shown = useMemo(() => {
    const live = [...pending].filter(([, entry]) => entry.savedAt === undefined || (answeredAt ?? 0) < entry.savedAt);
    if (!records || live.length === 0) return records;
    const byId = new Map(live);
    return records.map((record) => {
      const moved = byId.get(record.id);
      return moved ? { ...record, values: { ...record.values, [moved.field]: moved.value } } : record;
    });
  }, [records, pending, answeredAt]);

  return { records: shown, move };
}
