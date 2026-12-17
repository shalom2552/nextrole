import { copy } from "../copy/index.js";
import type { WeekStart } from "../days.js";
import { cleanText, fail, isRecord, ok, type ParseResult, tooLong } from "../parse.js";
import type { BooleanSetting, IntegerSetting } from "../settings/kinds.js";
import { integerError } from "../settings/integer.js";

const goals = copy.goals;

export const goalActivities = [
  { key: "applied", label: goals.applied, on: true, number: 10 },
  { key: "messagesSent", label: goals.messagesSent, on: true, number: 20 },
  { key: "tasksDone", label: goals.tasksDone, on: true, number: 10 },
  { key: "callsHeld", label: goals.callsHeld, on: false, number: 3 },
  { key: "peopleAdded", label: goals.peopleAdded, on: false, number: 5 },
  { key: "organizationsAdded", label: goals.organizationsAdded, on: false, number: 5 },
] as const;

export type GoalKey = (typeof goalActivities)[number]["key"];

export type GoalCounts = Record<GoalKey, number>;

export const goalOnKey = <K extends GoalKey>(key: K) => `${key}GoalOn` as const;

export const goalNumberKey = <K extends GoalKey>(key: K) => `${key}Goal` as const;

const goalNumber = (label: string, number: number): IntegerSetting => ({ kind: "integer", label: goals.number(label), min: 1, max: 999, default: number });

type GoalSettings = { [K in GoalKey as ReturnType<typeof goalOnKey<K>>]: BooleanSetting } & { [K in GoalKey as ReturnType<typeof goalNumberKey<K>>]: IntegerSetting };

export const goalSettings = Object.fromEntries(
  goalActivities.flatMap(({ key, label, on, number }) => [
    [goalOnKey(key), { kind: "boolean", label, default: on }],
    [goalNumberKey(key), goalNumber(label, number)],
  ]),
) as GoalSettings;

export interface HandGoal {
  id: string;
  name: string;
  number: number;
  on: boolean;
}

export type HandGoalDraft = Pick<HandGoal, "name">;

export type HandGoalPatch = Partial<Omit<HandGoal, "id">>;

export const handGoalNumber = (name: string) => goalNumber(name, 1);

export const maxGoalNameLength = 80;

export const goalNameTaken = copy.common.nameTakenError(copy.terms.goal);

const nameRequired = copy.common.requiredError(goals.name);

export function parseGoalName(input: unknown): ParseResult<string> {
  const name = typeof input === "string" ? cleanText(input) : "";
  if (!name) return fail(nameRequired);
  if (name.length > maxGoalNameLength) return fail(tooLong(goals.name, maxGoalNameLength));
  const lower = name.toLowerCase();
  if (goalActivities.some(({ label }) => label.toLowerCase() === lower)) return fail(goalNameTaken);
  return ok(name);
}

const patchKeys = ["name", "number", "on"];

export function parseHandGoalPatch(input: unknown): ParseResult<HandGoalPatch> {
  if (!isRecord(input)) return fail(goals.errors.notObject);
  const unknown = Object.keys(input).find((key) => !patchKeys.includes(key));
  if (unknown) return fail(goals.errors.unknownKey(unknown));
  const patch: HandGoalPatch = {};
  if (Object.hasOwn(input, "name")) {
    const name = parseGoalName(input.name);
    if (!name.ok) return name;
    patch.name = name.value;
  }
  if (Object.hasOwn(input, "number")) {
    const error = integerError(handGoalNumber(patch.name ?? goals.name), input.number);
    if (error) return fail(error);
    patch.number = input.number as number;
  }
  if (Object.hasOwn(input, "on")) {
    if (typeof input.on !== "boolean") return fail(goals.errors.onOrOff);
    patch.on = input.on;
  }
  return ok(patch);
}

export function parseHandGoalCreate(input: unknown): ParseResult<HandGoalDraft> {
  if (!isRecord(input)) return fail(goals.errors.notObject);
  const unknown = Object.keys(input).find((key) => key !== "name");
  if (unknown) return fail(goals.errors.unknownKey(unknown));
  const name = parseGoalName(input.name);
  return name.ok ? ok({ name: name.value }) : name;
}

export const handGoalsPath = "/api/goals";

export const handGoalPath = (id: string) => `${handGoalsPath}/${id}`;

export const goalTicksPath = (id: string) => `${handGoalPath(id)}/ticks`;

export const goalWeekPath = "/api/goals/week";

export interface WeekAsked {
  day: string;
  timeZone: string;
  weekStart: WeekStart;
}

const weekSearch = ({ day, timeZone, weekStart }: WeekAsked) => new URLSearchParams({ day, timeZone, weekStart });

export const goalWeekQuery = (asked: WeekAsked) => `${goalWeekPath}?${weekSearch(asked)}`;

export const goalUntickQuery = (id: string, asked: WeekAsked) => `${goalTicksPath(id)}?${weekSearch(asked)}`;

export interface HandGoalCount extends HandGoal {
  count: number;
}

export interface GoalWeek {
  from: string;
  to: string;
  counts: GoalCounts;
  hand: HandGoalCount[];
}
