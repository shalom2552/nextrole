import { copy, goalActivities, goalNumberKey, goalOnKey, type GoalWeek, type Settings, type WeekAsked } from "@nextrole/shared";
import { MinusIcon, PlusIcon } from "lucide-react";
import { type ComponentProps, type ReactNode, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { IconButton, softDisabled } from "../components/IconButton";
import { type GoalPress, useGoalPress } from "./api";

const words = copy.goals;

export interface GoalLine {
  key: string;
  name: string;
  count: number;
  number: number;
  hand: boolean;
}

export function goalLines(settings: Settings, week: GoalWeek): GoalLine[] {
  const counted = goalActivities
    .filter(({ key }) => settings[goalOnKey(key)])
    .map(({ key, label }) => ({ key, name: label, count: week.counts[key], number: settings[goalNumberKey(key)], hand: false }));
  const hand = week.hand.filter((goal) => goal.on).map((goal) => ({ key: goal.id, name: goal.name, count: goal.count, number: goal.number, hand: true }));
  return [...counted, ...hand];
}

export interface HandCount {
  shown: (line: GoalLine) => number;
  press: (line: GoalLine, more: boolean) => void;
}

interface Pending {
  shown: number;
  sending: number;
}

export function useHandCount(asked: WeekAsked): HandCount {
  const press = useGoalPress();
  const presses = useRef(0);
  const [pending, setPending] = useState<Readonly<Record<string, Pending>>>({});
  const shown = (line: GoalLine) => pending[line.key]?.shown ?? line.count;
  const settle = (id: string) => setPending(({ [id]: was, ...rest }) => (was && was.sending > 1 ? { ...rest, [id]: { ...was, sending: was.sending - 1 } } : rest));
  return {
    shown,
    press(line, more) {
      presses.current += 1;
      const sent: GoalPress = { id: line.key, more, asked, press: presses.current };
      setPending((was) => {
        const now = was[line.key];
        return { ...was, [line.key]: { shown: Math.max(0, (now?.shown ?? line.count) + (more ? 1 : -1)), sending: (now?.sending ?? 0) + 1 } };
      });
      void press.mutateAsync(sent).then(
        () => settle(line.key),
        () => settle(line.key),
      );
    },
  };
}

export function GoalCount({ count, number, className }: { count: number; number: number; className?: string }) {
  return (
    <span className={cn("relative shrink-0 text-body tabular-nums", className)}>
      <span className="sr-only">{words.of(count, number)}</span>
      <span aria-hidden className="text-end text-row-title">
        {count}
      </span>
      <span aria-hidden className="ps-inline text-faint">
        / {number}
      </span>
    </span>
  );
}

export function GoalBar({ count, number }: { count: number; number: number }) {
  const share = Math.min(1, count / number);
  return (
    <div aria-hidden className="h-goal-bar overflow-hidden rounded-full bg-muted">
      <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${share * 100}%` }} />
    </div>
  );
}

type HandButtonProps = Pick<ComponentProps<typeof IconButton>, "size"> & { line: GoalLine; more: boolean; counting: HandCount };

export function HandButton({ line, more, counting, size }: HandButtonProps) {
  const label = more ? words.more(line.name) : words.fewer(line.name);
  const none = !more && counting.shown(line) === 0;
  return <IconButton label={label} icon={more ? PlusIcon : MinusIcon} size={size} aria-disabled={none || undefined} className={softDisabled} onClick={() => !none && counting.press(line, more)} />;
}

export const shownCount = (line: GoalLine, counting: HandCount | undefined) => (counting ? counting.shown(line) : line.count);

export function GoalCountLine({ line, counting, lead }: { line: GoalLine; counting: HandCount | undefined; lead: ReactNode }) {
  return (
    <div className="flex min-h-control items-center gap-x-icon-label">
      {lead}
      {counting && <HandButton line={line} more={false} counting={counting} size="icon" />}
      <GoalCount count={shownCount(line, counting)} number={line.number} className="min-w-goal-count text-end" />
      {counting && <HandButton line={line} more counting={counting} size="icon" />}
    </div>
  );
}
