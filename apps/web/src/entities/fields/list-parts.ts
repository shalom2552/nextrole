import type { DeclaredFieldKind, FieldDefinition, FieldOfKind } from "@nextrole/shared";
import { CheckboxCell, ContactCell, DateCell, type FieldCell, NumberCell, OptionCell, RelationCell, SalaryCell, TextCell, UrlCell } from "./cells";

// How each kind shows in a list column, or null where it has none. Kept apart from the kinds' controls: record hit
// rows show a subtitle through these cells, and the controls hold the pickers that show those rows.
interface ListPart<K extends DeclaredFieldKind> {
  Cell: FieldCell<K>;
  // The column's least width in pixels, from what its values need ("Oct 17, 2026, 9:30 AM").
  minWidth: number | ((field: FieldOfKind<K>) => number);
}

const listParts: { [K in DeclaredFieldKind]: ListPart<K> | null } = {
  text: { Cell: TextCell, minWidth: 120 },
  longText: { Cell: TextCell, minWidth: 180 },
  richText: null,
  number: { Cell: NumberCell, minWidth: 90 },
  date: { Cell: DateCell, minWidth: (field) => (field.time ? 180 : 120) },
  checkbox: { Cell: CheckboxCell, minWidth: 80 },
  url: { Cell: UrlCell, minWidth: 120 },
  email: { Cell: ContactCell, minWidth: 220 },
  phone: { Cell: ContactCell, minWidth: 140 },
  singleOption: { Cell: OptionCell, minWidth: 120 },
  multiOption: { Cell: OptionCell, minWidth: 140 },
  relation: { Cell: RelationCell, minWidth: 140 },
  salary: { Cell: SalaryCell, minWidth: 140 },
};

export function listPart(field: FieldDefinition): ListPart<DeclaredFieldKind> | null {
  return listParts[field.kind] as ListPart<DeclaredFieldKind> | null;
}

// A header is one line that is never cut where it can be helped, so a column is at least as wide as its label: about
// 7px a character at the header's size, plus the cell's padding and the sort arrow.
const headerWidth = (label: string) => label.length * 7 + 40;

export function listedFields(fields: readonly FieldDefinition[]): { field: FieldDefinition; list: { Cell: FieldCell<DeclaredFieldKind>; minWidth: number } }[] {
  return fields.flatMap((field) => {
    const list = listPart(field);
    if (!list) return [];
    const least = typeof list.minWidth === "number" ? list.minWidth : list.minWidth(field as FieldOfKind<DeclaredFieldKind>);
    return [{ field, list: { Cell: list.Cell, minWidth: Math.max(least, headerWidth(field.label)) } }];
  });
}
