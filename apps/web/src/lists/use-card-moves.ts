import { copy, type EntityRecord, type EntityType } from "@nextrole/shared";
import { useCallback, useMemo, useRef, useState } from "react";
import { useUpdateEntity } from "../entities/api";
import { showErrorToast } from "../undo/undo";

interface Pending {
  field: string;
  value: unknown;
  move: number;
}

const nothingPending: ReadonlyMap<string, Pending> = new Map();

export interface CardMoves {
  records: readonly EntityRecord[] | undefined;
  move: (record: EntityRecord, field: string, value: unknown, name: string) => void;
}

export function useCardMoves(type: EntityType, records: readonly EntityRecord[] | undefined): CardMoves {
  const { mutateAsync: update } = useUpdateEntity(type);
  const [pending, setPending] = useState(nothingPending);
  const queues = useRef(new Map<string, Promise<void>>());
  const moves = useRef(0);

  const move = useCallback(
    (record: EntityRecord, field: string, value: unknown, name: string) => {
      const { id } = record;
      const at = ++moves.current;
      setPending((before) => new Map(before).set(id, { field, value, move: at }));
      const send = () =>
        update({ id, values: { [field]: value } }).then(
          () => undefined,
          (error: unknown) => showErrorToast(error, copy.lists.kanban.moveError(name)),
        );
      const sent = (queues.current.get(id) ?? Promise.resolve()).then(send);
      queues.current.set(id, sent);
      void sent.then(() => {
        if (queues.current.get(id) === sent) queues.current.delete(id);
        setPending((before) => {
          if (before.get(id)?.move !== at) return before;
          const after = new Map(before);
          after.delete(id);
          return after;
        });
      });
    },
    [update],
  );

  const shown = useMemo(
    () =>
      records && pending.size > 0
        ? records.map((record) => {
            const moved = pending.get(record.id);
            return moved ? { ...record, values: { ...record.values, [moved.field]: moved.value } } : record;
          })
        : records,
    [records, pending],
  );

  return { records: shown, move };
}
