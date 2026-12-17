import { copy, type DatedItem, type OccurrenceScope } from "@nextrole/shared";
import { type ReactNode, useCallback, useRef, useState } from "react";
import { useLast } from "../hooks/use-last";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { scopesFor } from "./block-draft";

type ScopeQuestion = "move" | "resize" | "delete" | "save";

interface Asked {
  title: string;
  body?: string;
  how: ScopeQuestion;
  scopes: readonly OccurrenceScope[];
}

const words = copy.calendar.repeatScope;
const titles: Readonly<Record<ScopeQuestion, (name: string) => string>> = {
  move: words.moveTitle,
  resize: words.resizeTitle,
  delete: words.deleteTitle,
  save: () => words.saveTitle,
};

type Ask = (item: DatedItem, how: ScopeQuestion, scopes?: readonly OccurrenceScope[], body?: string) => Promise<OccurrenceScope | null>;

export function useRepeatScope(today: string, seriesName: (item: DatedItem) => Promise<string>): { ask: Ask; dialog: ReactNode } {
  const [asked, setAsked] = useState<Asked | null>(null);
  const answer = useRef<((scope: OccurrenceScope | null) => void) | null>(null);
  const reply = useCallback((scope: OccurrenceScope | null) => {
    answer.current?.(scope);
    answer.current = null;
    setAsked(null);
  }, []);
  const ask = useCallback<Ask>(
    async (item, how, scopes, body) => {
      const day = item.occurrence;
      if (day === undefined) return null;
      if (item.routine) return "day";
      const name = item.series === undefined ? item.title : await seriesName(item).catch(() => item.title);
      answer.current?.(null);
      setAsked({ title: titles[how](name), body, how, scopes: scopes ?? scopesFor(day, today) });
      return new Promise<OccurrenceScope | null>((resolve) => {
        answer.current = resolve;
      });
    },
    [today, seriesName],
  );
  return { ask, dialog: <RepeatScopeDialog asked={asked} onAnswer={reply} /> };
}

interface RepeatScopeDialogProps {
  asked: Asked | null;
  onAnswer: (scope: OccurrenceScope | null) => void;
}

function RepeatScopeDialog({ asked, onAnswer }: RepeatScopeDialogProps) {
  const shown = useLast(asked);
  return (
    <ConfirmDialog
      open={asked !== null}
      title={shown?.title ?? ""}
      body={shown?.body}
      purpose={shown?.how === "delete" ? "delete" : "repeat"}
      choices={(shown?.scopes ?? []).map((scope) => ({ label: words[scope], onSelect: () => onAnswer(scope) }))}
      onCancel={() => onAnswer(null)}
    />
  );
}
