import { copy, type EntityRecord, entityTitle, isDoneReminder, noteType } from "@nextrole/shared";
import { CheckIcon, CircleCheckIcon } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { IconButton } from "../components/IconButton";
import { RowActionButton, useRowWrite } from "../components/RowActions";
import { type MarkableNote, markableNote, useMarkDone, useMarkNotDone } from "./use-mark-done";

const words = copy.records.notes;

export function MarkDoneButton({ note }: { note: MarkableNote }) {
  const markDone = useMarkDone();
  const write = useRowWrite();
  const button = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const own = button.current;
    if (!own) return;
    const widget = own.closest<HTMLElement>("[data-slot=dashboard-widget]");
    return () => {
      if (own === document.activeElement)
        queueMicrotask(() => {
          if (widget?.isConnected && !widget.contains(document.activeElement)) widget.focus({ preventScroll: true });
        });
    };
  }, []);
  return (
    <RowActionButton
      ref={button}
      write={write}
      action="done"
      icon={CheckIcon}
      tooltip={words.markDone.tooltip}
      label={words.markDone.label(note.title)}
      onPress={() => write.run(() => markDone(note), words.markDone.error)}
    />
  );
}

export function RecordMarkDone({ record }: { record: EntityRecord }) {
  const markDone = useMarkDone();
  const markNotDone = useMarkNotDone();
  const write = useRowWrite();
  const note = markableNote(record);
  const done = isDoneReminder(record.values);
  if (!done && note === null) return null;
  function press() {
    if (done) write.run(() => markNotDone({ id: record.id, title: entityTitle(noteType, record) }), words.markNotDone.error);
    else if (note) write.run(() => markDone(note), words.markDone.error);
  }
  return (
    <IconButton
      label={done ? words.markNotDone.label : words.markDone.tooltip}
      icon={done ? <CircleCheckIcon data-slot="done-mark" className="fill-primary text-primary-foreground [&_circle]:stroke-primary" /> : CheckIcon}
      variant="outline"
      size="icon"
      tone="default"
      aria-disabled={write.busy || undefined}
      onClick={press}
    />
  );
}
