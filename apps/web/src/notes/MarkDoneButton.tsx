import { copy, type EntityRecord, entityTitle, isDoneReminder, noteType } from "@nextrole/shared";
import { CheckIcon } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { DoneAction } from "../components/DoneAction";
import { RowActionButton, useRowWrite } from "../components/RowActions";
import { type Markable, useMarkDone } from "../entities/use-mark-done";
import { markableNote, useMarkNotDone } from "./use-mark-done";

const words = copy.records.notes;

export function MarkDoneButton({ note }: { note: Markable }) {
  const markDone = useMarkDone(noteType);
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
  const markDone = useMarkDone(noteType);
  const markNotDone = useMarkNotDone();
  const write = useRowWrite();
  const note = markableNote(record);
  const done = isDoneReminder(record.values);
  if (!done && note === null) return null;
  function press() {
    if (done) write.run(() => markNotDone({ id: record.id, title: entityTitle(noteType, record) }), words.markNotDone.error);
    else if (note) write.run(() => markDone(note), words.markDone.error);
  }
  return <DoneAction done={done} busy={write.busy} onPress={press} />;
}
