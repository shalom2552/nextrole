import { copy, type EntityRecord, entityTitle, isPinned, noteType } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { ArchiveIcon, CheckIcon, PaletteIcon, PinIcon, PinOffIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { memo, useId } from "react";
import { cn } from "@/lib/utils";
import { type Action, MoreMenu } from "../components/Actions";
import { cardFrame } from "../components/card-frame";
import { IconMark } from "../components/IconMark";
import { RowActionButton, type RowWrite, useRowWrite } from "../components/RowActions";
import { fetchEntityReferences } from "../entities/api";
import { recordPath } from "../entities/paths";
import { useDeleteConfirm } from "../entities/use-delete-confirm";
import { colorStyle } from "../option-lists/OptionBadge";
import { notePreview, whenLine } from "./note-cards";
import type { ChooseColor } from "./note-color";
import { type MarkableNote, markableNote } from "./use-mark-done";
import { WhenText } from "./WhenText";

const words = copy.records.notes;

export interface CardActions {
  done: (record: EntityRecord, note: MarkableNote, write: RowWrite) => void;
  pin: (record: EntityRecord, write: RowWrite) => void;
  chooseColor: ChooseColor;
  reopen: (record: EntityRecord, write: RowWrite) => void;
  archive: (record: EntityRecord, write: RowWrite) => void;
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
  tint: string | undefined;
  actions: CardActions;
}

export const NoteCard = memo(function NoteCard({ record, index, measure, position, of, today, now, tint, actions }: NoteCardProps) {
  const write = useRowWrite();
  const titleId = useId();
  const whenId = useId();
  const title = entityTitle(noteType, record);
  const preview = notePreview(record);
  const line = whenLine(record.values, today, now);
  const open = markableNote(record);
  const pinned = isPinned(record.values);
  const remove = useDeleteConfirm({
    references: () => fetchEntityReferences(noteType, record.id),
    alwaysAsk: false,
    count: 1,
    subject: record.id,
    title: copy.records.delete.confirmTitle(title),
    confirmLabel: copy.common.delete,
    failed: copy.records.delete.error(title),
    deleteNow: () => actions.remove(record, write),
  });
  const menu: Action[] = [
    { label: pinned ? words.pin.unpin : words.pin.pin, icon: pinned ? PinOffIcon : PinIcon, afterClose: () => actions.pin(record, write) },
    { label: words.color, icon: PaletteIcon, afterClose: (opener) => actions.chooseColor(record, write, opener) },
    ...(line?.tone === "done" ? [{ label: words.markNotDone.label, icon: RotateCcwIcon, afterClose: () => actions.reopen(record, write) }] : []),
    { label: copy.records.archiving.archive(noteType.labels), icon: ArchiveIcon, afterClose: () => actions.archive(record, write) },
    { label: copy.records.delete.action(noteType.labels), icon: Trash2Icon, variant: "destructive", disabled: remove.checking, afterClose: remove.start },
  ];
  return (
    <li
      ref={measure}
      data-index={index}
      aria-posinset={position}
      aria-setsize={of}
      aria-busy={write.busy || undefined}
      data-note-card={record.id}
      data-tint={tint === undefined ? undefined : ""}
      style={tint === undefined ? undefined : colorStyle(tint)}
      className={cn(cardFrame, "relative h-full min-w-0 hover:border-rule-strong hover:[--tint-edge:var(--rule-strong)]")}
    >
      <Link
        to={recordPath(noteType, record.id)}
        aria-labelledby={titleId}
        aria-describedby={line ? whenId : undefined}
        data-slot="note-card-link"
        className="absolute inset-0 rounded-frame"
      />
      <div className="flex min-w-0 items-center gap-buttons">
        <p id={titleId} dir="auto" className="min-w-0 flex-1 truncate text-row-title">
          {title}
        </p>
        {pinned && <IconMark label={words.pin.pinned} icon={PinIcon} className="relative z-10" />}
      </div>
      {preview && <p dir="auto" className="line-clamp-3 h-note-preview wrap-break-word whitespace-pre-line text-body text-muted-foreground normal-nums">{preview}</p>}
      <div className="mt-auto flex h-control-sm items-center gap-buttons">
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
      {remove.dialog}
    </li>
  );
});
