import { copy, type DeclaredFieldKind, type FieldDefinition, parseFieldValue } from "@nextrole/shared";
import type { InlineSaveOn } from "../../components/InlineField";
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
  SalaryControl,
  SingleOptionControl,
  TextControl,
  UrlControl,
} from "./controls";
import { sameIds, sameJson } from "./equals";
import { RelationControl } from "./relation";

interface WebKindPart<K extends DeclaredFieldKind> {
  Control: FieldControl<K>;
  saveOn: InlineSaveOn;
  placeholder?: string;
  wide: boolean;
  equals: (a: unknown, b: unknown) => boolean;
}

// An empty choice reads as the picker's own item that clears it, as the design's "None"; a box to type in reads "Empty".
const noChoice = copy.common.none;

const webKindParts: { [K in DeclaredFieldKind]: WebKindPart<K> } = {
  text: { Control: TextControl, saveOn: "commit", wide: false, equals: sameJson },
  longText: { Control: LongTextControl, saveOn: "commit", wide: true, equals: sameJson },
  richText: { Control: RichTextControl, saveOn: "commit", wide: true, equals: sameJson },
  number: { Control: NumberControl, saveOn: "commit", wide: false, equals: Object.is },
  date: { Control: DateControl, saveOn: "commit", wide: false, equals: sameJson },
  checkbox: { Control: CheckboxControl, saveOn: "change", wide: false, equals: Object.is },
  url: { Control: UrlControl, saveOn: "commit", placeholder: copy.records.fields.urlPlaceholder, wide: false, equals: sameJson },
  email: { Control: EmailControl, saveOn: "commit", placeholder: copy.records.fields.emailPlaceholder, wide: false, equals: sameJson },
  phone: { Control: PhoneControl, saveOn: "commit", placeholder: copy.records.fields.phonePlaceholder, wide: false, equals: sameJson },
  singleOption: { Control: SingleOptionControl, saveOn: "change", placeholder: noChoice, wide: false, equals: sameJson },
  multiOption: { Control: MultiOptionControl, saveOn: "change", placeholder: noChoice, wide: false, equals: sameIds },
  relation: { Control: RelationControl, saveOn: "change", placeholder: noChoice, wide: false, equals: sameIds },
  salary: { Control: SalaryControl, saveOn: "commit", placeholder: copy.records.fields.amountPlaceholder, wide: false, equals: sameJson },
};

export function webKindPart(field: FieldDefinition): WebKindPart<DeclaredFieldKind> {
  return webKindParts[field.kind] as WebKindPart<DeclaredFieldKind>;
}

// What the server would store for a value: the shared parser's clean form (outer spaces gone, a link's scheme added),
// or the value itself when the parser refuses it.
function stored(field: FieldDefinition, value: unknown): unknown {
  const parsed = parseFieldValue(field, value);
  return parsed.ok ? parsed.value : value;
}

// Two values of a field are the same once stored, so a value the server only cleans is no change from what it stored.
// Equal as they are, they skip the parse, which walks a whole document of notes.
export function sameFieldValue(field: FieldDefinition, a: unknown, b: unknown): boolean {
  const { equals } = webKindPart(field);
  return equals(a, b) || equals(stored(field, a), stored(field, b));
}
