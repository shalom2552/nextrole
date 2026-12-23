import type { EntityType, FieldDefinition } from "@nextrole/shared";

interface RecordPageFields {
  name: FieldDefinition;
  facts: FieldDefinition[];
  switches: FieldDefinition[];
  notes: FieldDefinition | null;
  tint: FieldDefinition | null;
  fieldCards: FieldDefinition[];
  panelCards: FieldDefinition[];
  card: FieldDefinition[];
}

export function recordPageFields(type: EntityType): RecordPageFields {
  const byKey = (key: string) => {
    const field = type.fields.find((candidate) => candidate.key === key);
    if (!field) throw new Error(`${type.slug} has no field ${key}.`);
    return field;
  };
  const { facts, switches = [], hidden = [], notes, notesTint, fieldCards = [], panelCards = [] } = type.recordPage;
  const placed = new Set<string>([type.titleField, ...facts, ...switches, ...hidden, ...fieldCards, ...panelCards, ...(notes ? [notes] : [])]);
  return {
    name: byKey(type.titleField),
    facts: facts.map(byKey),
    switches: switches.map(byKey),
    notes: notes ? byKey(notes) : null,
    tint: notes && notesTint ? byKey(notesTint) : null,
    fieldCards: fieldCards.map(byKey),
    panelCards: panelCards.map(byKey),
    card: type.fields.filter((field) => !placed.has(field.key)),
  };
}
