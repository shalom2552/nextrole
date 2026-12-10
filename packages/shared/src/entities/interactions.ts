import { records } from "../copy/records.js";
import { terms } from "../copy/terms.js";
import { type DerivedFrom, defineEntityType, type FieldOfKind } from "../entity-types.js";
import { fixedValueOf, hasDirection, type InteractionDirection, type InteractionKind, interactionKinds } from "../fixed-lists.js";

const hasLinks = (value: unknown): boolean => Array.isArray(value) && value.length > 0;

function namesAt(record: DerivedFrom, key: string, name: (found: { title: string; oneLine: string }) => string, leaveOut: string | undefined): string[] {
  const value = record.values[key];
  const ids = Array.isArray(value) ? value.filter((id): id is string => typeof id === "string" && id !== leaveOut) : [];
  return ids.flatMap((id) => {
    const found = record.related?.[id];
    return found ? [name(found)] : [];
  });
}

export const lastContactField = {
  key: "lastContact",
  label: terms.lastContact.title,
  kind: "date",
  time: true,
  computed: true,
} as const satisfies FieldOfKind<"date">;

export const waitingField = {
  key: "waiting",
  label: terms.waiting.title,
  kind: "fixedOption",
  fixedList: "waiting-states",
  computed: true,
  noValue: records.waiting.none,
} as const satisfies FieldOfKind<"fixedOption">;

type Words = (kind: InteractionKind, direction: InteractionDirection, names: readonly string[]) => string;

function wordsFor(record: DerivedFrom, words: Words, leaveOut?: string, applicationName: (found: { title: string; oneLine: string }) => string = (found) => found.oneLine): string {
  const kind = fixedValueOf(interactionKinds, record.values.kind)?.value;
  if (!kind) return terms.interaction.title.one;
  const direction = record.values.direction === "incoming" ? "incoming" : "outgoing";
  const names = [
    namesAt(record, "contacts", (found) => found.title, leaveOut),
    namesAt(record, "applications", applicationName, leaveOut),
    namesAt(record, "organizations", (found) => found.title, leaveOut),
  ].find((found) => found.length > 0);
  return words(kind, direction, names ?? []);
}

export const interactionName = (record: DerivedFrom, leaveOut?: string): string => wordsFor(record, records.interactions.name, leaveOut);

export const interactionLogged = (record: DerivedFrom): string => wordsFor(record, records.interactions.logged, undefined, (found) => found.title);

export const interactionType = defineEntityType({
  slug: "interactions",
  labels: terms.interaction,
  titleField: "title",
  fields: [
    { key: "title", label: terms.interaction.title.one, kind: "text", computed: true },
    { key: "occurredAt", label: records.interactions.occurredAt, kind: "date", time: true, required: true, initial: "now", role: "start", calendarNoun: terms.interaction },
    { key: "kind", label: records.interactions.kind, kind: "fixedOption", fixedList: "interaction-kinds", required: true },
    { key: "direction", label: records.interactions.direction, kind: "fixedOption", fixedList: "interaction-directions", required: true },
    { key: "medium", label: terms.medium.title.one, kind: "singleOption", list: "mediums" },
    { key: "contacts", label: terms.contact.title.many, kind: "relation", target: "contacts", several: true },
    { key: "applications", label: terms.application.title.many, kind: "relation", target: "applications", several: true },
    { key: "organizations", label: terms.organization.title.many, kind: "relation", target: "organizations", several: true },
    { key: "notes", label: terms.notes.title, kind: "richText", placeholder: records.fields.notePlaceholder },
  ],
  searchable: ["contacts", "applications", "organizations", "notes"],
  recordPage: {
    facts: ["occurredAt"],
    switches: ["kind", "direction"],
    appliesWhen: { direction: (values) => hasDirection(values.kind) },
    shownWhen: { organizations: (values) => !hasLinks(values.applications) && !hasLinks(values.contacts) },
    notes: "notes",
  },
  capabilities: { taggable: true, linkable: false, inNav: true, savedViews: true },
  list: { sort: { field: "occurredAt", direction: "desc" }, cardFields: ["medium"] },
  atLeastOne: { keys: ["contacts", "applications", "organizations"], message: records.interactions.linkRequired },
  derived: { title: (record) => interactionName(record) },
});
