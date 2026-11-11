import type { DeclaredFieldKind, FieldDefinition } from "@jobtracker/shared";
import {
  CheckboxCell,
  ContactCell,
  DateCell,
  type FieldCell,
  MultiOptionCell,
  NumberCell,
  SingleOptionCell,
  TextCell,
} from "./cells";
import {
  CheckboxControl,
  DateControl,
  EmailControl,
  type FieldControl,
  LongTextControl,
  MultiOptionControl,
  NumberControl,
  PhoneControl,
  RichTextControl,
  SingleOptionControl,
  TextControl,
  UrlControl,
} from "./controls";

interface WebKindPart<K extends DeclaredFieldKind> {
  Control: FieldControl<K>;
  // How a value shows in a list column; null for kinds too long for a column, which lists leave out.
  Cell: FieldCell<K> | null;
  equals: (a: unknown, b: unknown) => boolean;
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

// Chosen options are a set; the order they were picked in is no edit.
function sameSet(a: unknown, b: unknown): boolean {
  const left = Array.isArray(a) ? a : [];
  const right = Array.isArray(b) ? b : [];
  return left.length === right.length && left.every((item) => right.includes(item));
}

export const webKindParts: { [K in DeclaredFieldKind]: WebKindPart<K> } = {
  text: { Control: TextControl, Cell: TextCell, equals: sameJson },
  longText: { Control: LongTextControl, Cell: TextCell, equals: sameJson },
  richText: { Control: RichTextControl, Cell: null, equals: sameJson },
  number: { Control: NumberControl, Cell: NumberCell, equals: Object.is },
  date: { Control: DateControl, Cell: DateCell, equals: sameJson },
  checkbox: { Control: CheckboxControl, Cell: CheckboxCell, equals: Object.is },
  url: { Control: UrlControl, Cell: ContactCell, equals: sameJson },
  email: { Control: EmailControl, Cell: ContactCell, equals: sameJson },
  phone: { Control: PhoneControl, Cell: ContactCell, equals: sameJson },
  singleOption: { Control: SingleOptionControl, Cell: SingleOptionCell, equals: sameJson },
  multiOption: { Control: MultiOptionControl, Cell: MultiOptionCell, equals: sameSet },
};

export function webKindPart(field: FieldDefinition): WebKindPart<DeclaredFieldKind> {
  return webKindParts[field.kind] as WebKindPart<DeclaredFieldKind>;
}

export function listedFields(fields: readonly FieldDefinition[]): FieldDefinition[] {
  return fields.filter((field) => webKindPart(field).Cell !== null);
}
