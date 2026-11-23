import type { ComponentType } from "react";
import type { ListControls } from "../list-controls";
import { type FilterOf, type FilterType, type ListContext, type ListField, type ListFilter, type ListState, listStateReaders, parseFieldValue } from "@nextrole/shared";

export interface FilterEditorProps<T extends FilterType> {
  field: ListField;
  filter: FilterOf<T> | undefined;
  context: ListContext;
  touch: boolean;
  onChange: ListControls["onChange"];
}

export interface FilterUi<T extends FilterType> {
  condition: (filter: FilterOf<T>, field: ListField, context: ListContext) => string;
  Editor: ComponentType<FilterEditorProps<T>>;
}

type FilterChange = (state: ListState) => Pick<ListState, "filters">;

export const filterFor = (state: ListState, field: string) => state.filters.find((filter) => filter.field === field);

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

export const readsAsFilter = (filter: ListFilter) => listStateReaders.filters([filter]).ok;

export interface ComparisonDraft<Op extends string> {
  op: Op;
  first: string;
  second: string;
}

type Read<V> = (text: string) => V | null;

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

export function draftErrors<Op extends string>(draft: ComparisonDraft<Op>, range: Op, read: Read<unknown>, message: (text: string) => string) {
  const wrong = (text: string) => readBox(text, read) === undefined;
  return {
    ...(wrong(draft.first) && { first: message(draft.first) }),
    ...(draft.op === range && wrong(draft.second) && { second: message(draft.second) }),
  };
}

export function notReadMessage(field: ListField, kind: "number" | "date"): string {
  const read = parseFieldValue({ key: field.key, label: field.label, kind }, "?");
  return read.ok ? "" : read.message;
}

export function applyDraft(field: string, filter: ListFilter | null, had: boolean, onChange: (change: FilterChange) => void) {
  if (filter) onChange(putFilter(filter));
  else if (had) onChange(dropFilter(field));
}

export const searchPast = 7;
