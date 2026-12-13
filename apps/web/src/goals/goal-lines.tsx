import { copy, goalActivities, goalNumberKey, goalOnKey, type GoalWeek, type Settings, type WeekAsked } from "@nextrole/shared";
import { MinusIcon, PlusIcon } from "lucide-react";
import { type ComponentProps, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { IconButton } from "../components/IconButton";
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

export function useHandCount(asked: WeekAsked): HandCount {
  const press = useGoalPress();
  const presses = useRef(0);
  const [pending, setPending] = useState<Readonly<Record<string, number>>>({});
  const shift = (id: string, by: number) => setPending((was) => ({ ...was, [id]: (was[id] ?? 0) + by }));
  return {
    shown: (line) => Math.max(0, line.count + (pending[line.key] ?? 0)),
    press(line, more) {
      const by = more ? 1 : -1;
      presses.current += 1;
      const sent: GoalPress = { id: line.key, more, asked, press: presses.current };
      shift(line.key, by);
      void press.mutateAsync(sent).then(
        () => shift(line.key, -by),
        () => shift(line.key, -by),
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
  return <IconButton label={label} icon={more ? PlusIcon : MinusIcon} size={size} disabled={!more && counting.shown(line) === 0} onClick={() => counting.press(line, more)} />;
}
