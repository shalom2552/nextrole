import { copy, dueWords, type EntityRecord, type EntityValues, entityTitle, isRepeating, noteType, type Repeat } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { BellIcon, CheckIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { memo, useId } from "react";
import { cn } from "@/lib/utils";
import { type Action, MoreMenu } from "../components/Actions";
import { cardFrame } from "../components/Kanban";
import { RowActionButton, type RowWrite, useRowWrite } from "../components/RowActions";
import { dayTimeText } from "../entities/fields/cells";
import { recordPath } from "../entities/paths";
import { noteWhen, notePreview } from "./note-cards";
import { type DoneNote, doneNoteOf } from "./use-mark-done";

const words = copy.records.notes;

export interface CardActions {
  done: (record: EntityRecord, note: DoneNote, write: RowWrite) => void;
  reopen: (record: EntityRecord, write: RowWrite) => void;
  remove: (record: EntityRecord, write: RowWrite) => void;
}

interface NoteCardProps {
  record: EntityRecord;
  index: number;
  measure: ((element: Element | null) => void) | undefined;
  position: number;
  of: number;
  today: string;
  now: Date;
  actions: CardActions;
}

const tones = { due: "text-foreground", ahead: "text-muted-foreground", done: "text-faint" } as const;

type WhenLine = { tone: "due" | "ahead" | "done"; text: string };

export function whenLine(values: EntityValues, today: string, now: Date): WhenLine | null {
  const when = noteWhen(values, now);
  if (!when) return null;
  const said = when.tone === "done" ? words.doneMark : when.tone === "due" ? dueWords(when.at, today) : dayTimeText(values.reminder, today);
  const repeat = isRepeating(values) ? words.repeats(copy.optionLists.fixed.repeats[values.repeat as Repeat]) : null;
  return { tone: when.tone, text: [said, repeat].filter(Boolean).join(copy.common.separator) };
}

export function WhenText({ line, id, className }: { line: WhenLine; id?: string; className?: string }) {
  const Icon = line.tone === "done" ? CheckIcon : BellIcon;
  return (
    <p id={id} data-slot="note-when" data-tone={line.tone} className={cn("flex min-w-0 items-center gap-inline text-caption", tones[line.tone], className)}>
      <Icon aria-hidden className="size-icon shrink-0" />
      <span className="truncate">{line.text}</span>
    </p>
  );
}

export const NoteCard = memo(function NoteCard({ record, index, measure, position, of, today, now, actions }: NoteCardProps) {
  const write = useRowWrite();
  const titleId = useId();
  const whenId = useId();
  const title = entityTitle(noteType, record);
  const preview = notePreview(record);
  const line = whenLine(record.values, today, now);
  const open = doneNoteOf(record);
  const menu: Action[] = [
    ...(line?.tone === "done" ? [{ label: words.markNotDone.label, icon: RotateCcwIcon, afterClose: () => actions.reopen(record, write) }] : []),
    { label: copy.records.delete.action(noteType.labels), icon: Trash2Icon, variant: "destructive", afterClose: () => actions.remove(record, write) },
  ];
  return (
    <li
      ref={measure}
      data-index={index}
      aria-posinset={position}
      aria-setsize={of}
      aria-busy={write.busy || undefined}
      data-note-card={record.id}
      className={cn(cardFrame, "relative h-full min-w-0 hover:border-rule-strong")}
    >
      <Link
        to={recordPath(noteType, record.id)}
        aria-labelledby={titleId}
        aria-describedby={line ? whenId : undefined}
        data-slot="note-card-link"
        className="absolute inset-0 rounded-frame"
      />
      <p id={titleId} className="truncate text-row-title">
        {title}
      </p>
      <p className="line-clamp-3 h-note-preview wrap-break-word whitespace-pre-line text-body text-muted-foreground">{preview}</p>
      <div className="flex h-control-sm items-center gap-buttons">
        {line && <WhenText line={line} id={whenId} className="flex-1" />}
        <div data-slot="note-card-actions" className="relative ml-auto flex shrink-0 items-center">
          {open && (
            <RowActionButton
              write={write}
              action="done"
              icon={CheckIcon}
              tooltip={words.markDone.tooltip}
              label={words.markDone.label(title)}
              onPress={() => actions.done(record, open, write)}
            />
          )}
          <MoreMenu actions={menu} look="ghost" label={words.more(title)} trigger={{ "data-row-action": "more" }} />
        </div>
      </div>
    </li>
  );
});
