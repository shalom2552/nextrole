import { copy, type NoteChoice, noteType, type RichTextDoc } from "@nextrole/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { canAdd, pickerValues, usePickerHighlight } from "../components/picker/picker-highlight";
import { CommandItem } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { loadFailure } from "../api/query-client";
import { inputName } from "../components/native-input";
import { PickerCommand, PickerCreateItem, PickerEmpty, PickerError, PickerItemName, PickerList, PickerLoading, PickerRetry, pickerItem, pickerNote, pickerTwoLines } from "../components/picker/PickerMenu";
import { RichTextView } from "../components/rich-text/RichTextView";
import { useDebounced } from "../hooks/use-debounced";
import { PickerSearch } from "../components/picker/PickerSearch";
import { recordQuery, useCreateEntity } from "../entities/api";
import { useMinuteClock } from "../hooks/use-minute-clock";
import { useToday } from "../hooks/use-today";
import { showErrorToast } from "../undo/undo";
import { useNoteChoices } from "./api";
import { ColorDot } from "../option-lists/OptionBadge";
import { whenLine } from "./note-cards";
import { usePaletteHex } from "../option-lists/colors";
import { editedText } from "./EditedLine";
import { WhenText } from "./WhenText";

const words = copy.dashboard.kinds.stickyNote;
const relationWords = copy.common.components.relationPicker;

interface NotePickerProps {
  value: string | null | undefined;
  touch: boolean;
  onPick: (id: string, made?: boolean) => void;
}

export function NotePicker({ value, touch, onPick }: NotePickerProps) {
  const [search, setSearch] = useState("");
  const found = useNoteChoices(search);
  const create = useCreateEntity(noteType);
  const notes = found.data?.notes ?? [];
  const typed = search.trim();
  const canCreate = found.current && canAdd(
    typed,
    notes.map((note) => note.title),
  );
  const failure = loadFailure(found);
  const { highlighted, setActive } = usePickerHighlight({ ids: notes.map((note) => note.id), current: value ?? undefined, canCreate, failure: failure !== null });
  const highlightedNote = notes.find((note) => note.id === highlighted);
  const shown = highlightedNote ?? (highlighted === pickerValues.create ? { title: typed, preview: "" } : undefined);
  const item = pickerItem(touch);
  const more = found.data !== undefined && found.data.total > notes.length;
  const queryClient = useQueryClient();
  const tintOf = usePaletteHex();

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
    <div className="flex min-h-0 flex-1 flex-col md:h-note-picker">
      <PickerCommand shouldFilter={false} value={highlighted} onValueChange={setActive} className="flex min-h-0 flex-1 flex-col gap-picker-x">
        <PickerSearch value={search} onValueChange={setSearch} name={inputName("note-picker", "search")} label={words.search} placeholder={relationWords.searchOrCreate} />
        {failure && <PickerError error={failure} fallback={words.choicesError} />}
        <div className="flex min-h-0 flex-1 md:gap-dialog-x">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col md:max-w-note-picker-rows">
            <PickerList label={words.choose} touch={touch}>
              {found.current && !canCreate && <PickerEmpty>{typed === "" ? words.noNotes : copy.common.noMatches}</PickerEmpty>}
              {found.data === undefined && !failure && <PickerLoading label={copy.common.loading} />}
              {failure && <PickerRetry touch={touch} onRetry={() => void found.refetch()} />}
              {notes.map((note) => (
                <NoteRow key={note.id} note={note} hex={tintOf(note.color)} checked={note.id === value} className={item} onSelect={() => void pick(note.id)} />
              ))}
              {canCreate && <PickerCreateItem label={relationWords.create(noteType.labels.title.one, typed)} touch={touch} disabled={create.isPending} onSelect={() => void makeNote()} />}
              {more && found.data && <p className={pickerNote}>{words.more(notes.length, found.data.total)}</p>}
            </PickerList>
          </div>
          {!touch && <NotePreview note={shown} hex={tintOf(highlightedNote?.color ?? null)} />}
        </div>
      </PickerCommand>
    </div>
  );
}

interface NoteRowProps {
  note: NoteChoice;
  hex: string | undefined;
  checked: boolean;
  className: string;
  onSelect: () => void;
}

function NoteRow({ note, hex, checked, className, onSelect }: NoteRowProps) {
  const today = useToday();
  const now = useMinuteClock();
  const line = note.preview ? null : whenOf(note, today, now);
  const second = note.preview !== "" || line !== null;
  return (
    <CommandItem value={note.id} data-checked={checked} aria-checked={checked} onSelect={onSelect} className={cn(className, "items-start", second && pickerTwoLines)}>
      <span className="flex min-w-0 flex-1 flex-col self-center">
        <span className="flex min-w-0 items-center gap-option-dot-gap">
          {hex && <ColorDot hex={hex} className="size-option-dot" />}
          <PickerItemName name={note.title} />
        </span>
        {note.preview && <span className="line-clamp-2 text-caption wrap-break-word whitespace-pre-line text-muted-foreground normal-nums">{note.preview}</span>}
        {line && <WhenText line={line} />}
      </span>
    </CommandItem>
  );
}

const whenOf = (note: Partial<NoteChoice>, today: string, now: Date) =>
  note.reminder ? whenLine({ reminder: note.reminder, repeat: note.repeat, state: note.state }, today, now) : null;

const previewPauseMs = 200;

function NotePreview({ note, hex }: { note: (Pick<NoteChoice, "title" | "preview"> & Partial<NoteChoice>) | undefined; hex: string | undefined }) {
  const today = useToday();
  const now = useMinuteClock();
  const settled = useDebounced(note?.id ?? null, previewPauseMs);
  const read = useQuery({ ...recordQuery(noteType, settled ?? ""), enabled: settled !== null && settled === note?.id, staleTime: Number.POSITIVE_INFINITY });
  const record = read.data && read.data.id === note?.id ? read.data : undefined;
  const line = note ? whenOf(note, today, now) : null;
  const body = record ? ((record.values.body as RichTextDoc | null) ?? null) : undefined;
  return (
    <div aria-hidden data-slot="note-picker-preview" className="flex min-h-0 min-w-0 flex-1 flex-col gap-rows overflow-hidden rounded-card bg-surface-2 p-card">
      {note && (
        <>
          <p className="line-clamp-2 text-section-title wrap-break-word">
            {hex && <ColorDot hex={hex} className="me-option-dot-gap size-option-dot align-middle" />}
            {note.title}
          </p>
          {line && <WhenText line={line} />}
          <div className="min-h-0 flex-1 overflow-hidden wrap-break-word text-body">
            {body === undefined ? (
              <p className={cn("whitespace-pre-line normal-nums", note.preview ? "text-muted-foreground" : "text-faint")}>{note.preview || words.noText}</p>
            ) : body === null ? (
              <p className="text-faint">{words.noText}</p>
            ) : (
              <RichTextView value={body} />
            )}
          </div>
          <p className="min-h-lh text-caption text-faint">{record && editedText(record, today)}</p>
        </>
      )}
    </div>
  );
}
