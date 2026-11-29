import { copy } from "@nextrole/shared";
import { CheckIcon } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { focusMainColumnIfLost } from "../components/page-scroller";
import { RowActionButton, useRowWrite } from "../components/RowActions";
import { type MarkableNote, useMarkDone } from "./use-mark-done";

const words = copy.records.notes.markDone;

type Place = "header" | "widget";

function refocusFrom(own: HTMLElement, place: Place): () => void {
  if (place === "header") return focusMainColumnIfLost;
  const cell = own.closest<HTMLElement>("[data-slot=dashboard-widget]");
  return () => {
    if (cell?.isConnected && !cell.contains(document.activeElement)) cell.focus({ preventScroll: true });
  };
}

export function MarkDoneButton({ note, place }: { note: MarkableNote; place: Place }) {
  const markDone = useMarkDone();
  const write = useRowWrite();
  const button = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const own = button.current;
    if (!own) return;
    const refocus = refocusFrom(own, place);
    return () => {
      if (own === document.activeElement) queueMicrotask(refocus);
    };
  }, [place]);
  const press = () => write.run(() => markDone(note), words.error);
  if (place === "widget")
    return <RowActionButton ref={button} write={write} action="done" icon={CheckIcon} tooltip={words.tooltip} label={words.label(note.title)} onPress={press} />;
  return (
    <Button ref={button} aria-disabled={write.busy || undefined} onClick={press}>
      <CheckIcon data-icon="inline-start" />
      {words.tooltip}
    </Button>
  );
}
