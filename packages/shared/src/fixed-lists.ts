import { optionLists } from "./copy/option-lists.js";

const { fixed } = optionLists;

export interface FixedValue<V extends string = string> {
  value: V;
  label: string;
}

export interface FixedList<V extends string = string, S extends string = string> {
  slug: S;
  title: string;
  why: string;
  values: readonly FixedValue<V>[];
}

export function defineFixedList<const V extends string, const S extends string>(list: FixedList<V, S>): FixedList<V, S> {
  return list;
}

export const stageCategories = defineFixedList({
  slug: "stage-categories",
  title: fixed.stageCategories.title,
  why: fixed.stageCategories.why,
  values: [
    { value: "open", label: fixed.stageCategories.open },
    { value: "active", label: fixed.stageCategories.active },
    { value: "won", label: fixed.stageCategories.won },
    { value: "lost", label: fixed.stageCategories.lost },
  ],
});

export const interactionKinds = defineFixedList({
  slug: "interaction-kinds",
  title: fixed.interactionKinds.title,
  why: fixed.interactionKinds.why,
  values: [
    { value: "message", label: fixed.interactionKinds.message },
    { value: "call", label: fixed.interactionKinds.call },
    { value: "meeting", label: fixed.interactionKinds.meeting },
  ],
});

export const interactionDirections = defineFixedList({
  slug: "interaction-directions",
  title: fixed.interactionDirections.title,
  why: fixed.interactionDirections.why,
  values: [
    { value: "outgoing", label: fixed.interactionDirections.outgoing },
    { value: "incoming", label: fixed.interactionDirections.incoming },
  ],
});

export const salaryPeriods = defineFixedList({
  slug: "salary-periods",
  title: fixed.salaryPeriods.title,
  why: fixed.salaryPeriods.why,
  values: [
    { value: "year", label: fixed.salaryPeriods.year },
    { value: "month", label: fixed.salaryPeriods.month },
  ],
});

export const waitingStates = defineFixedList({
  slug: "waiting-states",
  title: fixed.waitingStates.title,
  why: fixed.waitingStates.why,
  values: [
    { value: "followUpDue", label: fixed.waitingStates.followUpDue },
    { value: "waitingOnMe", label: fixed.waitingStates.waitingOnMe },
    { value: "quiet", label: fixed.waitingStates.quiet },
    { value: "waitingOnThem", label: fixed.waitingStates.waitingOnThem },
    { value: "notStarted", label: fixed.waitingStates.notStarted },
    { value: "closed", label: fixed.waitingStates.closed },
  ],
});

export const repeats = defineFixedList({
  slug: "repeats",
  title: fixed.repeats.title,
  why: fixed.repeats.why,
  values: [
    { value: "never", label: fixed.repeats.never },
    { value: "daily", label: fixed.repeats.daily },
    { value: "weekly", label: fixed.repeats.weekly },
    { value: "monthly", label: fixed.repeats.monthly },
  ],
});

export const reminderStates = defineFixedList({
  slug: "reminder-states",
  title: fixed.reminderStates.title,
  why: fixed.reminderStates.why,
  values: [
    { value: "open", label: fixed.reminderStates.open },
    { value: "done", label: fixed.reminderStates.done },
  ],
});

export const fixedLists = [stageCategories, interactionKinds, interactionDirections, waitingStates, salaryPeriods, repeats, reminderStates] as const satisfies readonly FixedList[];

export type FixedListSlug = (typeof fixedLists)[number]["slug"];

export function fixedListOf(slug: FixedListSlug): FixedList {
  const found: FixedList | undefined = fixedLists.find((list) => list.slug === slug);
  if (!found) throw new Error(`no fixed list ${slug}`);
  return found;
}

export function fixedValuesOf(field: { fixedList: FixedListSlug; holds?: readonly string[] }): readonly FixedValue[] {
  const { values } = fixedListOf(field.fixedList);
  return field.holds ? values.filter((entry) => field.holds?.includes(entry.value)) : values;
}

export function fixedValueOf<V extends string>(list: FixedList<V>, value: unknown): FixedValue<V> | undefined {
  return list.values.find((entry) => entry.value === value);
}

export type StageCategory = (typeof stageCategories.values)[number]["value"];
export type InteractionKind = (typeof interactionKinds.values)[number]["value"];
export type InteractionDirection = (typeof interactionDirections.values)[number]["value"];

export const hasDirection = (kind: unknown): boolean => kind !== "meeting";
export type WaitingState = (typeof waitingStates.values)[number]["value"];
export type SalaryPeriod = (typeof salaryPeriods.values)[number]["value"];
export type Repeat = (typeof repeats.values)[number]["value"];
export type ReminderState = (typeof reminderStates.values)[number]["value"];
