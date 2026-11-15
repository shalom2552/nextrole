import { type CustomFieldKind, entityTypes, type FieldDefinition, optionLists } from "@jobtracker/shared";
import type { CustomFieldListing } from "./api";

export const customFieldKindLabels: Record<CustomFieldKind, string> = {
  text: "Text",
  longText: "Long text",
  number: "Number",
  date: "Date",
  checkbox: "Checkbox",
  url: "URL",
  email: "Email",
  phone: "Phone",
  list: "Select",
  relation: "Relation",
};

export const listTitles: Record<string, string> = Object.fromEntries(optionLists.map((list) => [list.slug, list.title]));

export function customKindText(field: CustomFieldListing, listTitle: (ref: string) => string): string {
  if (field.kind === "list") return `Select: ${listTitle(field.list)}`;
  if (field.kind === "relation") return `Relation: ${entityTypes.find((type) => type.slug === field.target)?.labels.plural ?? field.target}`;
  return customFieldKindLabels[field.kind];
}

export function builtInKindText(field: FieldDefinition): string {
  switch (field.kind) {
    case "singleOption":
    case "multiOption":
      return `Select: ${listTitles[field.list] ?? field.list}`;
    case "labeledValues":
      return "List of values";
    case "richText":
      return "Rich text";
    default:
      return customFieldKindLabels[field.kind];
  }
}

// The type word alone, for a built-in field's sheet, which shows its list on a row of its own.
export function builtInTypeLabel(field: FieldDefinition): string {
  return field.kind === "singleOption" || field.kind === "multiOption" ? customFieldKindLabels.list : builtInKindText(field);
}
