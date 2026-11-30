import { copy, type EntityRecord, noteType, readNoteColor } from "@nextrole/shared";
import { type ReactNode, useCallback, useRef, useState } from "react";
import type { RowWrite } from "../components/RowActions";
import { useUpdateEntity } from "../entities/api";
import { PaletteSurface } from "../option-lists/PalettePicker";

const words = copy.records.notes.coloring;

interface Coloring {
  id: string;
  color: string | null;
  write: RowWrite;
  opener: HTMLElement;
}

export type ChooseColor = (record: EntityRecord, write: RowWrite, opener: HTMLElement) => void;

export function useSetNoteColor() {
  const { mutateAsync } = useUpdateEntity(noteType);
  return useCallback((id: string, color: string | null, write: RowWrite) => write.run(() => mutateAsync({ id, values: { color } }), words.error), [mutateAsync]);
}

export function useNoteColoring(): { choose: ChooseColor; picker: ReactNode } {
  const setColor = useSetNoteColor();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<Coloring | null>(null);
  const picked = useRef<string | null | undefined>(undefined);

  const choose = useCallback<ChooseColor>((record, write, opener) => {
    picked.current = undefined;
    setNote({ id: record.id, color: readNoteColor(record.values.color), write, opener });
    setOpen(true);
  }, []);

  function afterClose() {
    const next = picked.current;
    picked.current = undefined;
    if (!note || next === undefined || next === note.color) return;
    setColor(note.id, next, note.write);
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
