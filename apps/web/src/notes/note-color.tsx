import { copy, type EntityRecord, noteType } from "@nextrole/shared";
import { type ReactNode, useCallback, useRef, useState } from "react";
import type { RowWrite } from "../components/RowActions";
import { useUpdateEntity } from "../entities/api";
import { PaletteSurface } from "../option-lists/PalettePicker";

const words = copy.records.notes.coloring;

export const noteColorOf = (values: Readonly<Record<string, unknown>>): string | null => (typeof values.color === "string" ? values.color : null);

interface Coloring {
  id: string;
  color: string | null;
  write: RowWrite;
  opener: HTMLElement | null;
}

export type ChooseColor = (record: EntityRecord, write: RowWrite, opener: HTMLElement | null) => void;

export function useNoteColoring(): { choose: ChooseColor; picker: ReactNode } {
  const { mutateAsync } = useUpdateEntity(noteType);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<Coloring | null>(null);
  const picked = useRef<string | null | undefined>(undefined);

  const choose = useCallback<ChooseColor>((record, write, opener) => {
    picked.current = undefined;
    setNote({ id: record.id, color: noteColorOf(record.values), write, opener });
    setOpen(true);
  }, []);

  function afterClose() {
    const next = picked.current;
    picked.current = undefined;
    if (!note || next === undefined || next === note.color) return;
    note.write.run(() => mutateAsync({ id: note.id, values: { color: next } }), words.error);
  }

  const picker = note && (
    <PaletteSurface
      open={open}
      onOpenChange={setOpen}
      anchor={note.opener}
      align="end"
      afterClose={afterClose}
      value={note.color}
      onPick={(next) => {
        picked.current = next;
      }}
    />
  );
  return { choose, picker };
}
