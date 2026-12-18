import { copy, goalActivities, goalNumberKey, goalOnKey, type GoalWeek, type Settings, type WeekAsked } from "@nextrole/shared";
import { MinusIcon, PlusIcon } from "lucide-react";
import { useRef, useState } from "react";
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

function GoalCount({ count, number }: { count: number; number: number }) {
  return (
    <span className="relative col-span-2 grid grid-cols-subgrid text-body tabular-nums">
      <span className="sr-only">{words.of(count, number)}</span>
      <span aria-hidden className="text-end text-row-title">
        {count}
      </span>
      <span aria-hidden className="ps-inline text-end text-faint">
        / {number}
      </span>
    </span>
  );
}

function GoalBar({ count, number }: { count: number; number: number }) {
  const share = Math.min(1, count / number);
  return (
    <div aria-hidden className="h-goal-bar overflow-hidden rounded-full bg-muted">
      <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${share * 100}%` }} />
    </div>
  );
}

type HandButtonProps = { line: GoalLine; more: boolean; counting: HandCount };

function HandButton({ line, more, counting }: HandButtonProps) {
  const label = more ? words.more(line.name) : words.fewer(line.name);
  const none = !more && counting.shown(line) === 0;
  return (
    <IconButton
      label={label}
      icon={more ? PlusIcon : MinusIcon}
      aria-disabled={none || undefined}
      className={cn(softDisabled, "pointer-coarse:size-button-hit")}
      onClick={() => !none && counting.press(line, more)}
    />
  );
}

const shownCount = (line: GoalLine, counting: HandCount | undefined) => (counting ? counting.shown(line) : line.count);

export function GoalRows({ lines, counting, bar = false, className }: { lines: readonly GoalLine[]; counting: HandCount | undefined; bar?: boolean; className?: string }) {
  return (
    <ul className={cn("grid grid-cols-[minmax(0,1fr)_auto_auto_auto]", className)}>
      {lines.map((line) => (
        <GoalRow key={line.key} line={line} counting={line.hand ? counting : undefined} bar={bar} />
      ))}
    </ul>
  );
}

function GoalRow({ line, counting, bar }: { line: GoalLine; counting: HandCount | undefined; bar: boolean }) {
  const count = shownCount(line, counting);
  return (
    <li
      data-slot="goal-row"
      className={cn("col-span-full grid min-h-compact-row grid-cols-subgrid pointer-coarse:min-h-button-hit items-center row-rule rule-start-card px-card", bar && "gap-y-label py-linked-row-y")}
    >
      <span className={cn("flex min-w-0 items-center pe-inline", !counting && "col-span-2")}>
        {!bar && (
          <span className="flex w-avatar shrink-0 justify-center">
            <GoalRing count={count} number={line.number} />
          </span>
        )}
        <span className={cn("truncate text-body", !bar && "ps-linked-row")}>{line.name}</span>
      </span>
      {counting && (
        <span className="flex pe-inline">
          <HandButton line={line} more={false} counting={counting} />
          <HandButton line={line} more counting={counting} />
        </span>
      )}
      <GoalCount count={count} number={line.number} />
      {bar && (
        <span className="col-span-full">
          <GoalBar count={count} number={line.number} />
        </span>
      )}
    </li>
  );
}

function GoalRing({ count, number }: { count: number; number: number }) {
  const share = Math.min(1, count / number);
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="size-control-icon -rotate-90">
      <circle cx="8" cy="8" r="6.5" fill="none" strokeWidth="3" className="stroke-muted" />
      {share > 0 && <circle cx="8" cy="8" r="6.5" fill="none" strokeWidth="3" strokeLinecap="round" pathLength="1" strokeDasharray={`${share} 1`} className="stroke-primary" />}
    </svg>
  );
}
