import { copy } from "../copy/index.js";
import type { WeekStart } from "../days.js";
import type { BooleanSetting, IntegerSetting } from "../settings/kinds.js";

const goals = copy.app.settings.goals;

export const goalActivities = [
  { key: "applied", label: goals.applied, on: true, number: 10 },
  { key: "messagesSent", label: goals.messagesSent, on: true, number: 20 },
  { key: "callsHeld", label: goals.callsHeld, on: false, number: 3 },
  { key: "peopleAdded", label: goals.peopleAdded, on: false, number: 5 },
  { key: "repliesReceived", label: goals.repliesReceived, on: false, number: 5 },
] as const;

export type GoalKey = (typeof goalActivities)[number]["key"];

export type GoalCounts = Record<GoalKey, number>;

export const goalOnKey = <K extends GoalKey>(key: K) => `${key}GoalOn` as const;

export const goalNumberKey = <K extends GoalKey>(key: K) => `${key}Goal` as const;

type GoalSettings = { [K in GoalKey as ReturnType<typeof goalOnKey<K>>]: BooleanSetting } & { [K in GoalKey as ReturnType<typeof goalNumberKey<K>>]: IntegerSetting };

export const goalSettings = Object.fromEntries(
  goalActivities.flatMap(({ key, label, on, number }) => [
    [goalOnKey(key), { kind: "boolean", label, default: on }],
    [goalNumberKey(key), { kind: "integer", label: goals.number(label), unit: goals.perWeek, min: 1, max: 999, default: number }],
  ]),
) as GoalSettings;

export const goalCountsPath = "/api/goals/counts";

export const goalCountsQuery = (day: string, timeZone: string, weekStart: WeekStart) => `${goalCountsPath}?${new URLSearchParams({ day, timeZone, weekStart })}`;

export interface GoalCountsAnswer {
  from: string;
  to: string;
  counts: GoalCounts;
}
