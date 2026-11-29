import { copy } from "@nextrole/shared";
import { CheckIcon } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { focusMainColumnIfLost } from "../components/page-scroller";
import { useRowWrite } from "../components/RowActions";
import { type MarkableNote, useMarkDone } from "./use-mark-done";

const words = copy.records.notes.markDone;

export function MarkDoneButton({ note }: { note: MarkableNote }) {
  const markDone = useMarkDone();
  const write = useRowWrite();
  const button = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const own = button.current;
    return () => {
      if (own === document.activeElement) queueMicrotask(focusMainColumnIfLost);
    };
  }, []);
  return (
    <Button ref={button} aria-disabled={write.busy || undefined} onClick={() => write.run(() => markDone(note), words.error)}>
      <CheckIcon data-icon="inline-start" />
      {words.tooltip}
    </Button>
  );
}
