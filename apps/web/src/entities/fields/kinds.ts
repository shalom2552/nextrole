import type { DeclaredFieldKind, FieldDefinition } from "@jobtracker/shared";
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

const webKindParts: { [K in DeclaredFieldKind]: WebKindPart<K> } = {
  text: { Control: TextControl, saveOn: "commit", wide: false, equals: sameJson },
  longText: { Control: LongTextControl, saveOn: "commit", wide: true, equals: sameJson },
  richText: { Control: RichTextControl, saveOn: "commit", wide: true, equals: sameJson },
  number: { Control: NumberControl, saveOn: "commit", wide: false, equals: Object.is },
  date: { Control: DateControl, saveOn: "commit", wide: false, equals: sameJson },
  checkbox: { Control: CheckboxControl, saveOn: "change", wide: false, equals: Object.is },
  url: { Control: UrlControl, saveOn: "commit", placeholder: "https://…", wide: false, equals: sameJson },
  email: { Control: EmailControl, saveOn: "commit", placeholder: "name@example.com", wide: false, equals: sameJson },
  phone: { Control: PhoneControl, saveOn: "commit", wide: false, equals: sameJson },
  singleOption: { Control: SingleOptionControl, saveOn: "change", wide: false, equals: sameJson },
  multiOption: { Control: MultiOptionControl, saveOn: "change", wide: false, equals: sameIds },
  relation: { Control: RelationControl, saveOn: "change", wide: false, equals: sameIds },
};

export function webKindPart(field: FieldDefinition): WebKindPart<DeclaredFieldKind> {
  return webKindParts[field.kind] as WebKindPart<DeclaredFieldKind>;
}
