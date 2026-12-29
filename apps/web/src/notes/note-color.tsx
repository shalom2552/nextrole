import { copy, type EntityRecord, noteType, readNoteColor } from "@nextrole/shared";
import { type ReactNode, useCallback } from "react";
import type { RowWrite } from "../components/RowActions";
import { useUpdateEntity } from "../entities/api";
import { useAnchoredPalette } from "../option-lists/PalettePicker";

const words = copy.records.notes.coloring;

export type ChooseColor = (record: EntityRecord, write: RowWrite, opener: HTMLElement) => void;

export function useSetNoteColor() {
  const { mutateAsync } = useUpdateEntity(noteType);
  return useCallback((id: string, color: string | null, write: RowWrite) => write.run(() => mutateAsync({ id, values: { color } }), words.error), [mutateAsync]);
}

export function useNoteColoring(): { choose: ChooseColor; picker: ReactNode } {
  const setColor = useSetNoteColor();
  const palette = useAnchoredPalette<{ id: string; write: RowWrite }>({
    onCommit: ({ id, write }, next) => setColor(id, next, write),
  });
  const choose = useCallback<ChooseColor>((record, write, opener) => palette.choose({ id: record.id, write }, readNoteColor(record.values.color), opener), [palette.choose]);
  return { choose, picker: palette.picker };
}
