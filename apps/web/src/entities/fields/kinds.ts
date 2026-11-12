import type { DeclaredFieldKind, FieldDefinition } from "@jobtracker/shared";
import type { InlineSaveOn } from "../../components/InlineField";
import {
  CheckboxCell,
  ContactCell,
  DateCell,
  type FieldCell,
  NumberCell,
  OptionCell,
  TextCell,
  UrlCell,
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
  // When a value edited in place saves: typed values on Enter or leaving the field, choices at once.
  saveOn: InlineSaveOn;
  // How a value shows in a list column, and the narrowest the column gets in pixels (see DataTableColumn); null for
  // kinds too long for a column.
  list: { Cell: FieldCell<K>; minWidth: number } | null;
  // Hint in an empty input; undefined for kinds with none.
  placeholder?: string;
  // Takes both columns of a two-column field grid.
  wide: boolean;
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
  text: { Control: TextControl, saveOn: "commit", list: { Cell: TextCell, minWidth: 120 }, wide: false, equals: sameJson },
  longText: { Control: LongTextControl, saveOn: "commit", list: { Cell: TextCell, minWidth: 180 }, wide: true, equals: sameJson },
  richText: { Control: RichTextControl, saveOn: "commit", list: null, wide: true, equals: sameJson },
  number: { Control: NumberControl, saveOn: "commit", list: { Cell: NumberCell, minWidth: 90 }, wide: false, equals: Object.is },
  date: { Control: DateControl, saveOn: "commit", list: { Cell: DateCell, minWidth: 120 }, wide: false, equals: sameJson },
  checkbox: { Control: CheckboxControl, saveOn: "change", list: { Cell: CheckboxCell, minWidth: 80 }, wide: false, equals: Object.is },
  url: { Control: UrlControl, saveOn: "commit", list: { Cell: UrlCell, minWidth: 120 }, placeholder: "https://…", wide: false, equals: sameJson },
  email: {
    Control: EmailControl,
    saveOn: "commit",
    list: { Cell: ContactCell, minWidth: 140 },
    placeholder: "name@example.com",
    wide: false,
    equals: sameJson,
  },
  phone: { Control: PhoneControl, saveOn: "commit", list: { Cell: ContactCell, minWidth: 120 }, wide: false, equals: sameJson },
  singleOption: { Control: SingleOptionControl, saveOn: "change", list: { Cell: OptionCell, minWidth: 120 }, wide: false, equals: sameJson },
  multiOption: { Control: MultiOptionControl, saveOn: "change", list: { Cell: OptionCell, minWidth: 140 }, wide: false, equals: sameSet },
};

export function webKindPart(field: FieldDefinition): WebKindPart<DeclaredFieldKind> {
  return webKindParts[field.kind] as WebKindPart<DeclaredFieldKind>;
}

type ListPart = NonNullable<WebKindPart<DeclaredFieldKind>["list"]>;

// The fields that show as list columns, each with its list part.
export function listedFields(fields: readonly FieldDefinition[]): { field: FieldDefinition; list: ListPart }[] {
  return fields.flatMap((field) => {
    const { list } = webKindPart(field);
    return list ? [{ field, list }] : [];
  });
}
