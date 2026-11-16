import type { ComponentType } from "react";
import type { ListControls } from "../list-controls";
import { type FilterOf, type FilterType, type ListContext, type ListField, type ListFilter, type ListState, listStateReaders, parseFieldValue } from "@jobtracker/shared";

export interface FilterEditorProps<T extends FilterType> {
  field: ListField;
  // The filter the list holds for the field now, if any.
  filter: FilterOf<T> | undefined;
  context: ListContext;
  touch: boolean;
  onChange: ListControls["onChange"];
}

// A filter type's face: what it keeps in words, for its chip and its field's row in the Filter menu, and its editor.
export interface FilterUi<T extends FilterType> {
  condition: (filter: FilterOf<T>, field: ListField, context: ListContext) => string;
  Editor: ComponentType<FilterEditorProps<T>>;
}

type FilterChange = (state: ListState) => Pick<ListState, "filters">;

export const filterFor = (state: ListState, field: string) => state.filters.find((filter) => filter.field === field);

// Built on the state as it is when the change lands, so two quick edits both count. A changed filter keeps its place,
// so its chip does not jump to the end.
export function putFilter(filter: ListFilter): FilterChange {
  return ({ filters }) => ({
    filters: filters.some((other) => other.field === filter.field)
      ? filters.map((other) => (other.field === filter.field ? filter : other))
      : [...filters, filter],
  });
}

export function dropFilter(field: string): FilterChange {
  return ({ filters }) => ({ filters: filters.filter((filter) => filter.field !== field) });
}

// The URL's reader drops every filter when one is refused, so an editor reads its boxes with it.
export const readsAsFilter = (filter: ListFilter) => listStateReaders.filters([filter]).ok;

// What a number or date editor's boxes hold as typed. The list filters by exactly what they show: a value that reads
// applies, a range with one end filled is at least or at most, and an empty box or one that does not read applies
// nothing, so no older filter keeps running unseen.
export interface ComparisonDraft<Op extends string> {
  op: Op;
  // The one value, or a range's From.
  first: string;
  second: string;
}

type Read<V> = (text: string) => V | null;

// A box's value: null when empty, undefined when it holds what does not read.
const readBox = <V>(text: string, read: Read<V>): V | null | undefined => (text.trim() === "" ? null : (read(text) ?? undefined));

export type DraftValue<V> = { one: V } | { from: V; to: V | null } | { from: null; to: V };

export function readDraft<Op extends string, V>(draft: ComparisonDraft<Op>, range: Op, read: Read<V>): DraftValue<V> | null {
  const first = readBox(draft.first, read);
  if (draft.op !== range) return first === null || first === undefined ? null : { one: first };
  const second = readBox(draft.second, read);
  if (first === undefined || second === undefined) return null;
  if (first !== null) return { from: first, to: second };
  return second === null ? null : { from: null, to: second };
}

// Which boxes hold text that does not read, with what to say at each.
export function draftErrors<Op extends string>(draft: ComparisonDraft<Op>, range: Op, read: Read<unknown>, message: string) {
  const wrong = (text: string) => readBox(text, read) === undefined;
  return {
    ...(wrong(draft.first) && { first: message }),
    ...(draft.op === range && wrong(draft.second) && { second: message }),
  };
}

// Said as a record's own field of the kind says it ("Headcount must be a number."), so one error has one wording.
export function notReadMessage(field: ListField, kind: "number" | "date"): string {
  const read = parseFieldValue({ key: field.key, label: field.label, kind }, "?");
  return read.ok ? "" : read.message;
}

// Writes the filter the boxes now show, or takes the field's filter off when they show none.
export function applyDraft(field: string, filter: ListFilter | null, had: boolean, onChange: (change: FilterChange) => void) {
  if (filter) onChange(putFilter(filter));
  else if (had) onChange(dropFilter(field));
}

// A list longer than this gets a search box.
export const searchPast = 7;
