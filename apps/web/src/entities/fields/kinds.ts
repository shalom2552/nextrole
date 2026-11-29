import { copy, type DeclaredFieldKind, type FieldDefinition, parseFieldValue, readDayTime, readFollowUp, readReminder } from "@nextrole/shared";
import type { InlineSaveOn } from "../../components/InlineField";
import { ReminderControl } from "./reminder";
import {
  CheckboxControl,
  DateControl,
  EmailControl,
  type FieldControl,
  FixedOptionControl,
  FollowUpControl,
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
  fills?: string;
  equals: (a: unknown, b: unknown) => boolean;
  loses?: (before: unknown, after: unknown) => boolean;
}

export function losesTimeOrNote(before: unknown, after: unknown): boolean {
  const was = readFollowUp(before);
  const now = readFollowUp(after);
  return was !== null && (losesTime(before, after) || (was.note !== null && !now?.note));
}

function losesTime(before: unknown, after: unknown): boolean {
  return readDayTime(before)?.timed === true && !readDayTime(after)?.timed;
}

function losesReminderPart(before: unknown, after: unknown): boolean {
  const was = readReminder(before);
  const now = readReminder(after);
  if (was === null) return false;
  if (now === null || losesTime(before, after) || (was.repeat !== "never" && now.repeat === "never")) return true;
  return was.days.some((day) => !now.days.includes(day));
}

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
  followUp: { Control: FollowUpControl, saveOn: "commit", wide: false, equals: sameJson, loses: losesTimeOrNote },
  reminder: { Control: ReminderControl, saveOn: "commit", wide: false, fills: "reminder", equals: sameJson, loses: losesReminderPart },
  fixedOption: { Control: FixedOptionControl, saveOn: "change", wide: false, equals: Object.is },
};

export function webKindPart(field: FieldDefinition): WebKindPart<DeclaredFieldKind> {
  return webKindParts[field.kind] as WebKindPart<DeclaredFieldKind>;
}

function stored(field: FieldDefinition, value: unknown): unknown {
  const parsed = parseFieldValue(field, value);
  return parsed.ok ? parsed.value : value;
}

export function sameFieldValue(field: FieldDefinition, a: unknown, b: unknown): boolean {
  const { equals } = webKindPart(field);
  return equals(a, b) || equals(stored(field, a), stored(field, b));
}
