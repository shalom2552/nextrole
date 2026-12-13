import { type DeclaredFieldKind, type FieldDefinition, type FieldOfKind, holdsDayTime } from "@nextrole/shared";
import { fixedListMarks } from "../../fixed-lists/marks";
import { CheckboxCell, ContactCell, DateCell, type FieldCell, FixedOptionCell, FollowUpCell, NumberCell, OptionCell, ReminderCell, RelationCell, SalaryCell, TextCell, UrlCell } from "./cells";

interface ListPart<K extends DeclaredFieldKind> {
  Cell: FieldCell<K>;
  minWidth: number | ((field: FieldOfKind<K>) => number);
  numeric?: true;
}

const listParts: { [K in DeclaredFieldKind]: ListPart<K> | null } = {
  text: { Cell: TextCell, minWidth: 140 },
  longText: { Cell: TextCell, minWidth: 180 },
  richText: null,
  number: { Cell: NumberCell, minWidth: 90, numeric: true },
  date: { Cell: DateCell, minWidth: (field) => (field.time && !field.dayOnly ? 210 : 130) },
  checkbox: { Cell: CheckboxCell, minWidth: 80 },
  url: { Cell: UrlCell, minWidth: 220 },
  email: { Cell: ContactCell, minWidth: 220 },
  phone: { Cell: ContactCell, minWidth: 170 },
  singleOption: { Cell: OptionCell, minWidth: 160 },
  multiOption: { Cell: OptionCell, minWidth: 140 },
  relation: { Cell: RelationCell, minWidth: 140 },
  recordLinks: { Cell: RelationCell, minWidth: 180 },
  salary: { Cell: SalaryCell, minWidth: 160, numeric: true },
  followUp: { Cell: FollowUpCell, minWidth: 210 },
  reminder: { Cell: ReminderCell, minWidth: 210 },
  fixedOption: { Cell: FixedOptionCell, minWidth: (field) => fixedListMarks[field.fixedList]?.minWidth ?? 110 },
};

export const blankWhenEmpty = (field: FieldDefinition) => holdsDayTime(field) || (field.kind === "fixedOption" && fixedListMarks[field.fixedList] !== undefined);

export function listPart(field: FieldDefinition): ListPart<DeclaredFieldKind> | null {
  return listParts[field.kind] as ListPart<DeclaredFieldKind> | null;
}

const headerWidth = (label: string) => label.length * 7 + 40;

export function listedFields(fields: readonly FieldDefinition[]): { field: FieldDefinition; list: { Cell: FieldCell<DeclaredFieldKind>; minWidth: number; numeric: boolean } }[] {
  return fields.flatMap((field) => {
    const list = listPart(field);
    if (!list) return [];
    const least = typeof list.minWidth === "number" ? list.minWidth : list.minWidth(field as FieldOfKind<DeclaredFieldKind>);
    return [{ field, list: { Cell: list.Cell, minWidth: Math.max(least, headerWidth(field.label)), numeric: list.numeric === true } }];
  });
}
