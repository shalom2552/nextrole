import { copy } from "@nextrole/shared";
import { CheckIcon } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { ActionButton } from "../components/Actions";
import { RowActionButton, useRowWrite } from "../components/RowActions";
import { useBelow } from "../hooks/use-below";
import { type MarkableNote, useMarkDone } from "./use-mark-done";

const words = copy.records.notes.markDone;

type Place = "reminder" | "widget";

const homes: Record<Place, { home: string; target?: string }> = {
  reminder: { home: "[data-slot=reminder]", target: "[data-slot=option-picker-trigger]" },
  widget: { home: "[data-slot=dashboard-widget]" },
};

function refocusFrom(own: HTMLElement, place: Place): () => void {
  const { home, target } = homes[place];
  const cell = own.closest<HTMLElement>(home);
  return () => {
    const to = target ? cell?.querySelector<HTMLElement>(target) : cell;
    if (to?.isConnected && !cell?.contains(document.activeElement)) to.focus({ preventScroll: true });
  };
}

export function MarkDoneButton({ note, place }: { note: MarkableNote; place: Place }) {
  const markDone = useMarkDone();
  const write = useRowWrite();
  const narrow = useBelow("sm");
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
  return <ActionButton ref={button} action={{ label: words.tooltip, icon: CheckIcon, busy: write.busy, onClick: press }} labeled={!narrow} />;
}
