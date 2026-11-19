import { customFieldKindLabels, entityTypeOf, type FieldDefinition, optionLists } from "@nextrole/shared";
import type { CustomFieldListing } from "./api";

export const listTitles: Record<string, string> = Object.fromEntries(optionLists.map((list) => [list.slug, list.title]));

export function customKindText(field: CustomFieldListing, listTitle: (ref: string) => string): string {
  if (field.kind === "list") return `Select: ${listTitle(field.list)}`;
  if (field.kind === "relation") return `Relation: ${entityTypeOf(field.target)?.labels.title.many ?? field.target}`;
  return customFieldKindLabels[field.kind];
}

export function builtInKindText(field: FieldDefinition): string {
  switch (field.kind) {
    case "singleOption":
    case "multiOption":
      return `Select: ${listTitles[field.list] ?? field.list}`;
    case "relation":
      return `${customFieldKindLabels.relation}: ${entityTypeOf(field.target)?.labels.title.many ?? field.target}`;
    case "richText":
      return "Rich text";
    case "salary":
      return "Salary";
    default:
      return customFieldKindLabels[field.kind];
  }
}

// The type word alone, for a built-in field's sheet, which shows its list on a row of its own.
export function builtInTypeLabel(field: FieldDefinition): string {
  if (field.kind === "singleOption" || field.kind === "multiOption") return customFieldKindLabels.list;
  return field.kind === "relation" ? customFieldKindLabels.relation : builtInKindText(field);
}
