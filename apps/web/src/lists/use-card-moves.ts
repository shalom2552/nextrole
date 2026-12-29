import { copy, doneFieldsOf, doneNoun, type EntityRecord, type EntityType, type EntityValues, movesOnDone, openState, type ReminderState, readReminder } from "@nextrole/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useRef, useState } from "react";
import { aimedValues, cachedDoneField } from "../api/done-sync";
import { tickKey, usePendingTicks } from "../api/pending-ticks";
import { useUpdateEntity } from "../entities/api";
import { useMarkDone } from "../entities/use-mark-done";
import { showErrorToast } from "../undo/undo";

interface Pending {
  values: EntityValues;
  move: number;
  savedAt?: number;
}

const nothingPending: ReadonlyMap<string, Pending> = new Map();
const nothingAimed: ReadonlyMap<string, boolean> = new Map();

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
  const queryClient = useQueryClient();
  const aims = usePendingTicks();

  const marksDone = useCallback((field: string, value: unknown) => doneFieldsOf(type)?.state === field && value === ("done" satisfies ReminderState), [type]);

  const movedValues = useCallback(
    (record: EntityRecord, field: string, value: unknown): EntityValues => {
      const done = doneFieldsOf(type);
      const doneField = cachedDoneField(queryClient, type);
      const picksDone = marksDone(field, value) || (doneField?.id === field && doneField.done === value);
      if (!done || !picksDone || !movesOnDone(type, record.values)) return { [field]: value };
      return { [done.state]: openState, ...(doneField && { [doneField.id]: null }) };
    },
    [type, queryClient, marksDone],
  );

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
      setPending((before) => new Map(before).set(id, { values: movedValues(record, field, value), move: at }));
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
    [write, holds, movedValues],
  );

  const hasDone = doneFieldsOf(type) !== null;
  const doneField = cachedDoneField(queryClient, type);
  const shown = useMemo(() => {
    const live = [...pending].filter(([, entry]) => entry.savedAt === undefined || (answeredAt ?? 0) < entry.savedAt);
    const aimed = hasDone || doneField ? aims : nothingAimed;
    if (!records || (live.length === 0 && aimed.size === 0)) return records;
    const byId = new Map(live);
    return records.map((record) => {
      const moved = byId.get(record.id);
      const aim = aimed.get(tickKey(type.slug, record.id));
      if (!moved && aim === undefined) return record;
      const values = moved ? { ...record.values, ...moved.values } : record.values;
      return { ...record, values: aim !== undefined ? aimedValues(doneField, type, values, aim) : values };
    });
  }, [records, pending, answeredAt, aims, hasDone, doneField, type]);

  return { records: shown, move };
}
