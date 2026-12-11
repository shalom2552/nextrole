import { copy, type DatedItem, entityTypeOf, type Noun, type OccurrenceScope } from "@nextrole/shared";
import { type ReactNode, useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogViewBody, ResponsiveDialog } from "../components/ResponsiveDialog";

export type ScopeQuestion = "change" | "delete";

interface Asked {
  title: string;
  thing: Noun;
}

const words = copy.calendar.repeatScope;

export function useRepeatScope(today: string): { ask: (item: DatedItem, how: ScopeQuestion, closed?: () => void) => Promise<OccurrenceScope | null>; dialog: ReactNode } {
  const [asked, setAsked] = useState<Asked | null>(null);
  const answer = useRef<((scope: OccurrenceScope | null) => void) | null>(null);
  const closed = useRef<(() => void) | undefined>(undefined);
  const reply = useCallback((scope: OccurrenceScope | null) => {
    answer.current?.(scope);
    answer.current = null;
    setAsked(null);
  }, []);
  const ask = useCallback(
    (item: DatedItem, how: ScopeQuestion, afterClose?: () => void) => {
      const thing = entityTypeOf(item.type)?.labels;
      if (item.occurrence === undefined || !thing) return Promise.resolve(null);
      if (item.occurrence < today) return Promise.resolve<OccurrenceScope>("day");
      answer.current?.(null);
      closed.current = afterClose;
      setAsked({ title: how === "change" ? words.changeTitle(item.title) : words.deleteTitle(item.title), thing });
      return new Promise<OccurrenceScope | null>((resolve) => {
        answer.current = resolve;
      });
    },
    [today],
  );
  return { ask, dialog: <RepeatScopeDialog asked={asked} onAnswer={reply} afterClose={() => closed.current?.()} /> };
}

interface RepeatScopeDialogProps {
  asked: Asked | null;
  onAnswer: (scope: OccurrenceScope | null) => void;
  afterClose: () => void;
}

function RepeatScopeDialog({ asked, onAnswer, afterClose }: RepeatScopeDialogProps) {
  const [held, setHeld] = useState(asked);
  if (asked && asked !== held) setHeld(asked);
  const shown = asked ?? held;
  return (
    <ResponsiveDialog
      open={asked !== null}
      onOpenChange={(open) => !open && onAnswer(null)}
      afterClose={afterClose}
      title={shown?.title ?? ""}
      description={shown ? words.description(shown.thing) : undefined}
    >
      <DialogViewBody
        footer={
          <Button variant="outline" onClick={() => onAnswer(null)}>
            {copy.common.cancel}
          </Button>
        }
      >
        <div className="flex flex-col gap-buttons">
          <Button variant="outline" onClick={() => onAnswer("day")}>
            {words.day}
          </Button>
          <Button variant="outline" onClick={() => onAnswer("after")}>
            {words.after}
          </Button>
        </div>
      </DialogViewBody>
    </ResponsiveDialog>
  );
}
