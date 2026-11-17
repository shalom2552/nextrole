export interface FixedValue<V extends string = string> {
  value: V;
  label: string;
}

export interface FixedList<V extends string = string> {
  slug: string;
  title: string;
  why: string;
  values: readonly FixedValue<V>[];
}

export function defineFixedList<const V extends string>(list: FixedList<V>): FixedList<V> {
  return list;
}

export const stageCategories = defineFixedList({
  slug: "stage-categories",
  title: "Stage categories",
  why: "Every stage belongs to one of these, and the pipeline's logic reads the category, not the stage's name.",
  values: [
    { value: "open", label: "Open" },
    { value: "active", label: "Active" },
    { value: "won", label: "Won" },
    { value: "lost", label: "Lost" },
  ],
});

export const interactionKinds = defineFixedList({
  slug: "interaction-kinds",
  title: "Interaction kinds",
  why: "What an interaction was; follow-ups and stats count them by kind.",
  values: [
    { value: "message", label: "Message" },
    { value: "call", label: "Call" },
    { value: "meeting", label: "Meeting" },
  ],
});

export const interactionDirections = defineFixedList({
  slug: "interaction-directions",
  title: "Interaction directions",
  why: "Who started an interaction; a reply is an incoming message.",
  values: [
    { value: "outgoing", label: "Outgoing" },
    { value: "incoming", label: "Incoming" },
  ],
});

// The first is the period a new salary starts with.
export const salaryPeriods = defineFixedList({
  slug: "salary-periods",
  title: "Salary periods",
  why: "A salary is an amount per one of these; sorting and filtering compare its yearly value.",
  values: [
    { value: "year", label: "Per year" },
    { value: "month", label: "Per month" },
  ],
});

export const fixedLists = [stageCategories, interactionKinds, interactionDirections, salaryPeriods] as const satisfies readonly FixedList[];

export type StageCategory = (typeof stageCategories.values)[number]["value"];
export type InteractionKind = (typeof interactionKinds.values)[number]["value"];
export type InteractionDirection = (typeof interactionDirections.values)[number]["value"];
export type SalaryPeriod = (typeof salaryPeriods.values)[number]["value"];
