import type { DeclaredFieldKind, FieldDefinition } from "@nextrole/shared";
import { CheckboxCell, ContactCell, DateCell, type FieldCell, NumberCell, OptionCell, RelationCell, SalaryCell, TextCell, UrlCell } from "./cells";

// How each kind shows in a list column, or null where it has none. Kept apart from the kinds' controls: record hit
// rows show a subtitle through these cells, and the controls hold the pickers that show those rows.
interface ListPart<K extends DeclaredFieldKind> {
  Cell: FieldCell<K>;
  minWidth: number;
}

const listParts: { [K in DeclaredFieldKind]: ListPart<K> | null } = {
  text: { Cell: TextCell, minWidth: 120 },
  longText: { Cell: TextCell, minWidth: 180 },
  richText: null,
  number: { Cell: NumberCell, minWidth: 90 },
  date: { Cell: DateCell, minWidth: 120 },
  checkbox: { Cell: CheckboxCell, minWidth: 80 },
  url: { Cell: UrlCell, minWidth: 120 },
  email: { Cell: ContactCell, minWidth: 140 },
  phone: { Cell: ContactCell, minWidth: 120 },
  singleOption: { Cell: OptionCell, minWidth: 120 },
  multiOption: { Cell: OptionCell, minWidth: 140 },
  relation: { Cell: RelationCell, minWidth: 140 },
  salary: { Cell: SalaryCell, minWidth: 140 },
};

export function listPart(field: FieldDefinition): ListPart<DeclaredFieldKind> | null {
  return listParts[field.kind] as ListPart<DeclaredFieldKind> | null;
}

export function listedFields(fields: readonly FieldDefinition[]): { field: FieldDefinition; list: ListPart<DeclaredFieldKind> }[] {
  return fields.flatMap((field) => {
    const list = listPart(field);
    return list ? [{ field, list }] : [];
  });
}
