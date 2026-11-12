import type { EntityType, FieldDefinition } from "@jobtracker/shared";

export interface RecordPageFields {
  name: FieldDefinition;
  facts: FieldDefinition[];
  notes: FieldDefinition | null;
  card: FieldDefinition[];
}

// Each field of a type in its place on a record's page, as its `recordPage` declares.
export function recordPageFields(type: EntityType): RecordPageFields {
  const byKey = (key: string) => {
    const field = type.fields.find((candidate) => candidate.key === key);
    if (!field) throw new Error(`${type.slug} has no field ${key}.`);
    return field;
  };
  const { facts, notes } = type.recordPage;
  const placed = new Set<string>([type.titleField, ...facts, ...(notes ? [notes] : [])]);
  return {
    name: byKey(type.titleField),
    facts: facts.map(byKey),
    notes: notes ? byKey(notes) : null,
    card: type.fields.filter((field) => !placed.has(field.key)),
  };
}
