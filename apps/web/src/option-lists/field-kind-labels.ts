import type { DeclaredFieldKind } from "@jobtracker/shared";

export const fieldKindLabels: Record<DeclaredFieldKind, string> = {
  text: "Text",
  longText: "Long text",
  richText: "Rich text",
  number: "Number",
  date: "Date",
  checkbox: "Checkbox",
  url: "Link",
  email: "Email",
  phone: "Phone",
  singleOption: "Option",
  multiOption: "Options",
  labeledValues: "List of values",
};
