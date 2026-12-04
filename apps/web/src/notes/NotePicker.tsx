import { copy, isDated, isDoneReminder, type NoteChoice, noteType, reminderOrder } from "@nextrole/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { CommandGroup } from "@/components/ui/command";
import { canAdd, pickerValues, usePickerHighlight } from "../components/picker/picker-highlight";
import { cn } from "@/lib/utils";
import { loadFailure } from "../api/query-client";
import { inputName } from "../components/native-input";
import { PickerChoiceItem, PickerCommand, PickerCreateItem, PickerEmpty, PickerError, PickerItemLines, PickerLead, PickerList, PickerLoading, PickerRetry, pickerGroup, pickerNote, pickerTwoLines } from "../components/picker/PickerMenu";
import { PickerSearch } from "../components/picker/PickerSearch";
import { recordQuery, useCreateEntity } from "../entities/api";
import { useMinuteClock } from "../hooks/use-minute-clock";
import { useToday } from "../hooks/use-today";
import { showErrorToast } from "../undo/undo";
import { useNoteChoices } from "./api";
import { ColorDot } from "../option-lists/OptionBadge";
import { whenLine } from "./note-cards";
import { usePaletteHex } from "../option-lists/colors";
import { WhenText } from "./WhenText";
import { EditedLine } from "./EditedLine";
import { RichTextView } from "../components/rich-text/RichTextView";
import { richTextSize } from "../components/rich-text/RichTextFrame";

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
  const groups = useMemo(() => groupChoices(notes), [notes]);
  const ordered = groups.flatMap((group) => group.notes);
  const typed = search.trim();
  const canCreate = found.current && canAdd(
    typed,
    notes.map((note) => note.title),
  );
  const failure = loadFailure(found);
  const { highlighted, setActive } = usePickerHighlight({ ids: ordered.map((note) => note.id), waiting: !found.current, current: value ?? undefined, canCreate, failure: failure !== null });
  const highlightedNote = notes.find((note) => note.id === highlighted);
  const shown = highlightedNote ?? (highlighted === pickerValues.create ? { title: typed } : undefined);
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
    <div className="flex min-h-0 flex-1 flex-col">
      <PickerCommand shouldFilter={false} value={highlighted} onValueChange={setActive} className="flex min-h-0 flex-1 flex-col">
        <PickerSearch value={search} onValueChange={setSearch} name={inputName("note-picker", "search")} label={words.search} placeholder={relationWords.searchOrCreate} />
        {failure && <PickerError error={failure} fallback={words.choicesError} />}
        <div className="flex min-h-0 flex-1 md:gap-dialog-x">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col md:max-w-note-picker-rows">
            <PickerList label={words.choose} touch={touch}>
              {found.current && !canCreate && <PickerEmpty>{typed === "" ? words.noNotes : copy.common.noMatches}</PickerEmpty>}
              {!found.current && !failure && <PickerLoading label={copy.common.loading} />}
              {failure && <PickerRetry touch={touch} onRetry={() => void found.refetch()} />}
              {groups.map((group) => (
                <CommandGroup key={group.key} heading={copy.records.notes.segments[group.key]} className={pickerGroup}>
                  {group.notes.map((note) => (
                    <NoteRow key={note.id} note={note} hex={tintOf(note.color)} checked={value ? note.id === value : undefined} old={!found.current} touch={touch} onSelect={() => void pick(note.id)} />
                  ))}
                </CommandGroup>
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

type ChoiceGroup = { key: "notes" | "reminders"; notes: NoteChoice[] };

const reminderKey = (note: NoteChoice) => ({ id: note.id, title: note.title, at: note.reminder?.at ?? "" });

const valuesOf = (note: Partial<NoteChoice>) => ({ reminder: note.reminder, state: note.state });

const isDone = (note: NoteChoice) => isDoneReminder(valuesOf(note));

function groupChoices(notes: readonly NoteChoice[]): ChoiceGroup[] {
  const plain = notes.filter((note) => !isDated(valuesOf(note)));
  const dated = notes.filter((note) => isDated(valuesOf(note)));
  const open = dated.filter((note) => !isDone(note)).toSorted((a, b) => reminderOrder(reminderKey(a), reminderKey(b)));
  const groups: ChoiceGroup[] = [
    { key: "notes", notes: plain },
    { key: "reminders", notes: [...open, ...dated.filter(isDone)] },
  ];
  return groups.filter((group) => group.notes.length > 0);
}

interface NoteRowProps {
  note: NoteChoice;
  hex: string | undefined;
  checked: boolean | undefined;
  old: boolean;
  touch: boolean;
  onSelect: () => void;
}

function NoteRow({ note, hex, checked, old, touch, onSelect }: NoteRowProps) {
  const today = useToday();
  const now = useMinuteClock();
  const line = whenOf(note, today, now);
  return (
    <PickerChoiceItem
      value={note.id}
      checked={checked}
      disabled={old}
      touch={touch}
      className={pickerTwoLines}
      lead={<PickerLead>{hex && <ColorDot hex={hex} className="size-option-dot" />}</PickerLead>}
      onSelect={onSelect}
    >
      <PickerItemLines
        stacked
        name={note.title}
        detail={line ? <WhenText line={line} /> : note.preview ? <span className="normal-nums">{note.preview}</span> : <span className="text-faint">{words.noText}</span>}
      />
    </PickerChoiceItem>
  );
}

const whenOf = (note: Partial<NoteChoice>, today: string, now: Date) =>
  note.reminder ? whenLine(valuesOf(note), today, now) : null;

function NotePreview({ note, hex }: { note: (Pick<NoteChoice, "title"> & Partial<NoteChoice>) | undefined; hex: string | undefined }) {
  const today = useToday();
  const now = useMinuteClock();
  const line = note ? whenOf(note, today, now) : null;
  return (
    <div aria-hidden inert data-slot="note-picker-preview" className="mt-picker-x flex min-h-0 min-w-0 flex-1 flex-col gap-rows overflow-hidden rounded-card bg-surface-2 p-card">
      {note && (
        <>
          <p dir="auto" className="line-clamp-2 text-section-title wrap-break-word">
            {hex && <ColorDot hex={hex} className="me-option-dot-gap size-option-dot align-middle" />}
            {note.title}
          </p>
          {line && <WhenText line={line} />}
          <div data-more="end" className="min-h-0 flex-1 overflow-hidden edge-fade-y">
            {note.body ? <RichTextView value={note.body} className={richTextSize} /> : <p className={cn("text-faint", richTextSize)}>{words.noText}</p>}
          </div>
          {note.createdAt && note.updatedAt && <EditedLine record={{ createdAt: note.createdAt, updatedAt: note.updatedAt }} />}
        </>
      )}
    </div>
  );
}
