import { copy, type EntityRecord, entityTitle, isPinned, noteType } from "@nextrole/shared";
import { useCallback } from "react";
import { useUpdateEntity } from "../entities/api";

const words = copy.records.notes.pin;

export interface PinnableNote {
  id: string;
  title: string;
  pinned: boolean;
}

export const pinnableNote = (record: EntityRecord): PinnableNote => ({ id: record.id, title: entityTitle(noteType, record), pinned: isPinned(record.values) });

export const pinError = ({ pinned }: PinnableNote) => (pinned ? words.unpinError : words.error);

export function usePin(): (note: PinnableNote) => Promise<void> {
  const { mutateAsync } = useUpdateEntity(noteType);
  return useCallback(
    async ({ id, title, pinned }: PinnableNote) => {
      await mutateAsync({ id, values: { pinned: !pinned }, said: { label: pinned ? words.undone(title) : words.done(title) } });
    },
    [mutateAsync],
  );
}
