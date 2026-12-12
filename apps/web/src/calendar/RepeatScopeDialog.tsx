import { copy, type DatedItem, type OccurrenceScope } from "@nextrole/shared";
import { type ReactNode, useCallback, useRef, useState } from "react";
import { ConfirmDialog } from "../components/ConfirmDialog";

export type ScopeQuestion = "move" | "resize" | "delete";

interface Asked {
  title: string;
  how: ScopeQuestion;
  past: boolean;
}

const words = copy.calendar.repeatScope;
const titles: Readonly<Record<ScopeQuestion, (name: string) => string>> = { move: words.moveTitle, resize: words.resizeTitle, delete: words.deleteTitle };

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
      if (item.occurrence === undefined) return Promise.resolve(null);
      answer.current?.(null);
      setAsked({ title: titles[how](item.title), how, past: item.occurrence < today });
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
  const scopes: readonly OccurrenceScope[] = shown?.past ? ["day", "all"] : ["day", "after", "all"];
  return (
    <ConfirmDialog
      open={asked !== null}
      title={shown?.title ?? ""}
      purpose={shown?.how === "delete" ? "delete" : "repeat"}
      choices={scopes.map((scope) => ({ label: words[scope], onSelect: () => onAnswer(scope) }))}
      onCancel={() => onAnswer(null)}
    />
  );
}
