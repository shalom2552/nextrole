import { copy, type DatedItem, entityTypeOf, type Noun, type OccurrenceScope } from "@nextrole/shared";
import { type ReactNode, useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DialogViewBody, ResponsiveDialog } from "../components/ResponsiveDialog";

export type ScopeQuestion = "change" | "delete";

interface Asked {
  title: string;
  thing: Noun;
  past: boolean;
}

const words = copy.calendar.repeatScope;

export function useRepeatScope(today: string): { ask: (item: DatedItem, how: ScopeQuestion) => Promise<OccurrenceScope | null>; dialog: ReactNode } {
  const [asked, setAsked] = useState<Asked | null>(null);
  const answer = useRef<((scope: OccurrenceScope | null) => void) | null>(null);
  const reply = useCallback((scope: OccurrenceScope | null) => {
    answer.current?.(scope);
    answer.current = null;
    setAsked(null);
  }, []);
  const ask = useCallback(
    (item: DatedItem, how: ScopeQuestion) => {
      const thing = entityTypeOf(item.type)?.labels;
      if (item.occurrence === undefined || !thing) return Promise.resolve(null);
      answer.current?.(null);
      setAsked({ title: how === "change" ? words.changeTitle(item.title) : words.deleteTitle(item.title), thing, past: item.occurrence < today });
      return new Promise<OccurrenceScope | null>((resolve) => {
        answer.current = resolve;
      });
    },
    [today],
  );
  return { ask, dialog: <RepeatScopeDialog asked={asked} onAnswer={reply} /> };
}

interface RepeatScopeDialogProps {
  asked: Asked | null;
  onAnswer: (scope: OccurrenceScope | null) => void;
}

function RepeatScopeDialog({ asked, onAnswer }: RepeatScopeDialogProps) {
  const [held, setHeld] = useState(asked);
  if (asked && asked !== held) setHeld(asked);
  const shown = asked ?? held;
  return (
    <ResponsiveDialog open={asked !== null} onOpenChange={(open) => !open && onAnswer(null)} title={shown?.title ?? ""} description={shown ? words.description(shown.thing) : undefined}>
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
          {!shown?.past && (
            <Button variant="outline" onClick={() => onAnswer("after")}>
              {words.after}
            </Button>
          )}
          <Button variant="outline" onClick={() => onAnswer("all")}>
            {words.all}
          </Button>
        </div>
      </DialogViewBody>
    </ResponsiveDialog>
  );
}
