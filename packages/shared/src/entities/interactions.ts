import { records } from "../copy/records.js";
import { terms } from "../copy/terms.js";
import { type DerivedFrom, defineEntityType } from "../entity-types.js";
import { interactionKinds } from "../fixed-lists.js";

function namesAt(record: DerivedFrom, key: string, name: (found: { title: string; oneLine: string }) => string): string[] {
  const value = record.values[key];
  const ids = Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
  return ids.flatMap((id) => {
    const found = record.related?.[id];
    return found ? [name(found)] : [];
  });
}

export function interactionName(record: DerivedFrom): string {
  const kind = interactionKinds.values.find((entry) => entry.value === record.values.kind)?.value;
  if (!kind) return terms.interaction.title.one;
  const direction = record.values.direction === "incoming" ? "incoming" : "outgoing";
  const names = [
    namesAt(record, "contacts", (found) => found.title),
    namesAt(record, "applications", (found) => found.oneLine),
    namesAt(record, "organizations", (found) => found.title),
  ].find((found) => found.length > 0);
  return records.interactions.name(kind, direction, names ?? []);
}

export const interactionType = defineEntityType({
  slug: "interactions",
  labels: terms.interaction,
  titleField: "title",
  fields: [
    { key: "title", label: terms.interaction.title.one, kind: "text", computed: true },
    { key: "occurredAt", label: records.interactions.occurredAt, kind: "date", time: true, required: true, initial: "now" },
    { key: "kind", label: records.interactions.kind, kind: "fixedOption", fixedList: "interaction-kinds", required: true },
    { key: "direction", label: records.interactions.direction, kind: "fixedOption", fixedList: "interaction-directions", required: true },
    { key: "medium", label: terms.medium.title.one, kind: "singleOption", list: "mediums" },
    { key: "contacts", label: terms.contact.title.many, kind: "relation", target: "contacts", several: true },
    { key: "applications", label: terms.application.title.many, kind: "relation", target: "applications", several: true },
    { key: "organizations", label: terms.organization.title.many, kind: "relation", target: "organizations", several: true },
    { key: "notes", label: terms.notes.title, kind: "richText", placeholder: records.fields.notePlaceholder },
  ],
  searchable: ["contacts", "applications", "organizations", "notes"],
  recordPage: { facts: ["occurredAt", "kind", "direction", "medium"], notes: "notes" },
  capabilities: { taggable: true, linkable: false, inNav: true },
  list: { sort: { field: "occurredAt", direction: "desc" } },
  atLeastOne: { keys: ["contacts", "applications", "organizations"], message: records.interactions.linkRequired },
  derived: { title: interactionName },
});
