import { copy, customFieldKindLabels, entityTypeOf, type FieldDefinition, fixedListOf, optionLists, type CustomFieldDefinition } from "@nextrole/shared";

export const listTitles: Record<string, string> = Object.fromEntries(optionLists.map((list) => [list.slug, list.title]));

export function customKindText(field: CustomFieldDefinition, listTitle: (ref: string) => string): string {
  if (field.kind === "list") return copy.fields.kindWith(copy.fields.types.list, listTitle(field.list));
  if (field.kind === "relation") return copy.fields.kindWith(customFieldKindLabels.relation, entityTypeOf(field.target)?.labels.title.many ?? field.target);
  return customFieldKindLabels[field.kind];
}

export function builtInKindText(field: FieldDefinition): string {
  return field.computed ? copy.fields.automaticKind(kindText(field)) : kindText(field);
}

function kindText(field: FieldDefinition): string {
  switch (field.kind) {
    case "singleOption":
    case "multiOption":
      return copy.fields.kindWith(copy.fields.types.list, listTitles[field.list] ?? field.list);
    case "relation":
      return copy.fields.kindWith(customFieldKindLabels.relation, entityTypeOf(field.target)?.labels.title.many ?? field.target);
    case "recordLinks":
      return customFieldKindLabels.relation;
    case "richText":
      return copy.fields.types.richText;
    case "salary":
      return copy.fields.types.salary;
    case "followUp":
      return copy.fields.types.followUp;
    case "reminder":
      return copy.fields.types.reminder;
    case "fixedOption":
      return copy.fields.kindWith(copy.fields.types.list, fixedListOf(field.fixedList).title);
    default:
      return customFieldKindLabels[field.kind];
  }
}

export function builtInTypeLabel(field: FieldDefinition): string {
  if (field.kind === "singleOption" || field.kind === "multiOption" || field.kind === "fixedOption") return customFieldKindLabels.list;
  return field.kind === "relation" || field.kind === "recordLinks" ? customFieldKindLabels.relation : builtInKindText(field);
}
