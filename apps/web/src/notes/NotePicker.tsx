import { copy, type NoteChoice, noteType } from "@nextrole/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { CommandItem } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { loadFailure } from "../api/query-client";
import { inputName } from "../components/native-input";
import { PickerCommand, PickerCreateItem, PickerEmpty, PickerError, PickerItemName, PickerList, PickerLoading, PickerRetry, pickerItem, pickerNote } from "../components/picker/PickerMenu";
import { PickerSearch } from "../components/picker/PickerSearch";
import { recordQuery, useCreateEntity } from "../entities/api";
import { useMinuteClock } from "../hooks/use-minute-clock";
import { useToday } from "../hooks/use-today";
import { showErrorToast } from "../undo/undo";
import { useNoteChoices } from "./api";
import { WhenText, whenLine } from "./NoteCard";

const words = copy.dashboard.kinds.stickyNote;
const relation = copy.common.components.relationPicker;
const making = "create";

interface NotePickerProps {
  value: string | null | undefined;
  touch: boolean;
  onPick: (id: string, made?: boolean) => void;
}

export function NotePicker({ value, touch, onPick }: NotePickerProps) {
  const [search, setSearch] = useState("");
  const [active, setActive] = useState("");
  const found = useNoteChoices(search);
  const create = useCreateEntity(noteType);
  const notes = found.data?.notes ?? [];
  const typed = search.trim();
  const canCreate = typed !== "" && found.current && !notes.some((note) => note.title.toLowerCase() === typed.toLowerCase());
  const failure = loadFailure(found);
  const values = [...notes.map((note) => note.id), ...(canCreate ? [making] : []), ...(failure ? ["retry"] : [])];
  const highlighted = values.includes(active) ? active : (notes.find((note) => note.id === value)?.id ?? values[0] ?? "");
  const shown = notes.find((note) => note.id === highlighted) ?? (highlighted === making ? { title: typed, preview: "" } : undefined);
  const item = pickerItem(touch);
  const more = found.data !== undefined && found.data.total > notes.length;
  const queryClient = useQueryClient();

  async function pick(id: string) {
    await queryClient.prefetchQuery(recordQuery(noteType, id));
    onPick(id);
  }

  async function makeNote() {
    if (create.isPending) return;
    try {
      const { data } = await create.mutateAsync({ title: typed });
      onPick(data.id, true);
    } catch (error) {
      showErrorToast(error, copy.records.relation.createError(typed));
    }
  }

  return (
    <div data-slot="note-picker" className="flex min-h-0 flex-1 flex-col md:h-note-picker">
      <PickerCommand shouldFilter={false} value={highlighted} onValueChange={setActive} className="flex min-h-0 flex-1 flex-col gap-picker-x">
        <PickerSearch value={search} onValueChange={setSearch} name={inputName("note-picker", "search")} label={words.search} placeholder={relation.searchOrCreate} />
        {failure && <PickerError error={failure} fallback={words.choicesError} />}
        <div className="flex min-h-0 flex-1 md:gap-dialog-x">
          <div data-slot="note-picker-rows" className="flex min-h-0 min-w-0 flex-1 flex-col md:max-w-note-picker-rows">
            <PickerList label={words.choose} touch={touch}>
              {found.current && !canCreate && <PickerEmpty>{typed === "" ? words.noNotes : copy.common.noMatches}</PickerEmpty>}
              {found.data === undefined && !failure && <PickerLoading label={copy.common.loading} />}
              {failure && <PickerRetry touch={touch} onRetry={() => void found.refetch()} />}
              {notes.map((note) => (
                <NoteRow key={note.id} note={note} checked={note.id === value} className={item} onSelect={() => void pick(note.id)} />
              ))}
              {canCreate && <PickerCreateItem label={relation.create(noteType.labels.title.one, typed)} touch={touch} disabled={create.isPending} onSelect={() => void makeNote()} />}
              {more && found.data && <p className={pickerNote}>{words.more(notes.length, found.data.total)}</p>}
            </PickerList>
          </div>
          {!touch && <NotePreview note={shown} />}
        </div>
      </PickerCommand>
    </div>
  );
}

interface NoteRowProps {
  note: NoteChoice;
  checked: boolean;
  className: string;
  onSelect: () => void;
}

function NoteRow({ note, checked, className, onSelect }: NoteRowProps) {
  return (
    <CommandItem value={note.id} data-checked={checked} aria-checked={checked} onSelect={onSelect} className={cn(className, "items-start")}>
      <span className="flex min-w-0 flex-1 flex-col">
        <PickerItemName name={note.title} />
        <span className={cn("line-clamp-2 text-caption wrap-break-word whitespace-pre-line", note.preview ? "text-muted-foreground" : "text-faint")}>{note.preview || words.noText}</span>
      </span>
    </CommandItem>
  );
}

function NotePreview({ note }: { note: Pick<NoteChoice, "title" | "preview"> & Partial<NoteChoice> | undefined }) {
  const today = useToday();
  const now = useMinuteClock();
  const line = note?.reminder ? whenLine({ reminder: note.reminder, repeat: note.repeat, state: note.state }, today, now) : null;
  return (
    <div aria-hidden data-slot="note-picker-preview" className="flex min-h-0 min-w-0 flex-1 flex-col gap-rows overflow-hidden rounded-card bg-surface-2 p-card">
      {note && (
        <>
          <p className="line-clamp-2 text-section-title wrap-break-word">{note.title}</p>
          {line && <WhenText line={line} />}
          <p className={cn("min-h-0 flex-1 overflow-hidden wrap-break-word whitespace-pre-line text-body", note.preview ? "text-muted-foreground" : "text-faint")}>{note.preview || words.noText}</p>
        </>
      )}
    </div>
  );
}
