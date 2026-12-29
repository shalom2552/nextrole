import { lastContactField } from "../entities/interactions.js";
import { isRequiredField, isStoredField } from "../entity-types.js";
import type { EntityRecord } from "../fields/entity-values.js";
import type { ResolvedEntityType, ResolvedField } from "../fields/custom-fields.js";
import { waitingStates } from "../fixed-lists.js";
import { isClosedStage, type OptionListRef, stagesList } from "../option-lists/registry.js";
import type { FilterType } from "./filters.js";
import { updatedKey } from "./keys.js";
import { byDay, type FilterChoice, type ListContext, type ListGrouping, listKindOf, type SortKey } from "./kinds.js";
import type { ListSort, SortDirection, ViewTypeId } from "./state.js";
import { lists } from "../copy/lists.js";

export interface ListField {
  key: string;
  label: string;
  field: ResolvedField | null;
  title: boolean;
  required: boolean;
  text: ((record: EntityRecord, context: ListContext) => string) | null;
  sortKey: ((record: EntityRecord, context: ListContext) => SortKey | null) | null;
  tiesByCreated?: true;
  sinks?: (record: EntityRecord) => boolean;
  filter: FilterType | null;
  filterValue: (record: EntityRecord, context: ListContext) => unknown;
  filterHint?: string;
  options: ((context: ListContext) => readonly FilterChoice[]) | null;
  grouping: ListGrouping | null;
  column: boolean;
  opensOn?: SortDirection;
  boardDefault?: true;
  columnOff?: true;
  oneWay?: true;
}

const updated: ListField = {
  key: updatedKey,
  label: lists.state.updated,
  field: null,
  title: false,
  required: false,
  text: null,
  sortKey: (record) => Date.parse(record.updatedAt) || null,
  filter: "date",
  filterValue: (record) => record.updatedAt,
  options: null,
  grouping: byDay(lists.state.noValue(lists.state.updated), (record) => record.updatedAt),
  column: false,
};

export const relevanceKey = "relevance";

const instantOf = (value: unknown) => (typeof value === "string" && Date.parse(value)) || 0;

const lastActivity = (record: EntityRecord) => Math.max(instantOf(record.updatedAt), instantOf(record.values[lastContactField.key]));

const pastEveryInstant = 2 ** 43;

const byRankThenNewest = (rank: number, at: number) => rank * pastEveryInstant - at;

type StageField = Extract<ResolvedField, { kind: "singleOption" }>;

function relevanceRank(record: EntityRecord, context: ListContext, waiting: string, stage: StageField | undefined) {
  const index = waitingStates.values.findIndex((entry) => entry.value === record.values[waiting]);
  if (index !== -1) return index;
  const option = stage && context.options(stage.list).find((one) => one.id === record.values[stage.key]);
  return waitingStates.values.length + (option && isClosedStage(option) ? 1 : 0);
}

const relevance = (waiting: string | undefined, stage: StageField | undefined): ListField => ({
  key: relevanceKey,
  label: lists.state.relevance,
  field: null,
  title: false,
  required: false,
  text: null,
  sortKey: (record, context) => byRankThenNewest(waiting ? relevanceRank(record, context, waiting, stage) : 0, lastActivity(record)),
  filter: null,
  filterValue: () => null,
  options: null,
  grouping: null,
  column: false,
  oneWay: true,
});

export function listFieldsOf(type: ResolvedEntityType): readonly ListField[] {
  const fields = type.fields.map((field): ListField => {
    const kind = listKindOf(field);
    const { text, sortKey, filterValue, options } = kind;
    const sortable = sortKey !== null && (kind.sortable?.(field) ?? true);
    const done = field.kind === "reminder" ? field.done : undefined;
    return {
      key: field.key,
      label: field.label,
      field,
      title: field.key === type.titleField,
      required: isRequiredField(type, field),
      text: text && type.searchable.includes(field.key) ? (record, context) => text(record.values[field.key], field, record, context) : null,
      sortKey: sortable ? (record, context) => sortKey(record.values[field.key], field, record, context) : null,
      ...(kind.tiesByCreated && { tiesByCreated: true }),
      ...(done && { sinks: (record: EntityRecord) => done.is(record.values) }),
      filter: kind.filter,
      filterValue: filterValue ? (record, context) => filterValue(record.values[field.key], field, record, context) : (record) => record.values[field.key],
      ...(kind.filterHint !== undefined && { filterHint: kind.filterHint }),
      options: options ? (context) => options(field, context) : null,
      grouping: kind.grouping?.(field) ?? null,
      column: kind.column,
    };
  });
  const opens = type.list?.sort;
  const board = type.list?.kanban;
  const waiting = type.fields.find((field) => field.kind === "fixedOption" && field.fixedList === waitingStates.slug);
  const tracked = waiting || type.fields.some((field) => field.key === lastContactField.key);
  const stage = type.fields.find((field): field is StageField => field.kind === "singleOption" && field.list === stagesList.slug);
  return [...fields, updated, ...(tracked ? [relevance(waiting?.key, stage)] : [])].map((field) => ({
    ...field,
    ...(field.key === opens?.field && { opensOn: opens.direction }),
    ...(field.key === board && { boardDefault: true as const, ...(field.grouping && !field.grouping.dropValue && { grouping: { ...field.grouping, dropValue: (key: string | null) => key } }) }),
    ...(type.list?.columnsOff?.includes(field.key) && { columnOff: true as const }),
  }));
}

export function optionListRefsIn(fields: readonly (ResolvedField | null)[]): OptionListRef[] {
  const refs = fields.flatMap((field) => (field?.kind === "singleOption" || field?.kind === "multiOption" ? [field.list] : []));
  return [...new Set(refs)];
}

export const optionListRefsOf = (type: ResolvedEntityType): OptionListRef[] => optionListRefsIn(type.fields);

export const groupHidesColumn = (fields: readonly ListField[], group: string | null): string | null => {
  const grouping = group === null ? undefined : fields.find((field) => field.key === group)?.grouping;
  return group !== null && !grouping?.byTime && !grouping?.several ? group : null;
};

export function groupingFor(field: ListField | undefined, viewType: ViewTypeId): ListGrouping | null {
  const grouping = field?.grouping ?? null;
  return grouping?.board && viewType === "kanban" ? { ...grouping, ...grouping.board } : grouping;
}

export function boardFields(fields: readonly ListField[]): readonly ListField[] {
  return fields.filter((field) => field.grouping?.dropValue);
}

export const canBeBoard = (fields: readonly ListField[]) => boardFields(fields).length > 0;

export function boardGroup(fields: readonly ListField[], group: string | null): string | null {
  const board = boardFields(fields);
  return (board.find((field) => field.key === group) ?? board.find((field) => field.boardDefault) ?? board[0])?.key ?? null;
}

const isDateField = (field: ListField) => field.field !== null && field.field.internal !== true && (field.field.kind === "date" || field.field.kind === "followUp" || field.field.kind === "reminder");

export function calendarFields(fields: readonly ListField[]): readonly ListField[] {
  return fields.filter(isDateField);
}

export const canBeCalendar = (fields: readonly ListField[]) => calendarFields(fields).length > 0;

export function calendarField(fields: readonly ListField[], key: string | null): string | null {
  const dates = calendarFields(fields);
  const picked =
    dates.find((field) => field.key === key) ??
    dates.find((field) => field.field !== null && (field.field.role === "start" || field.field.role === "due")) ??
    dates.find((field) => field.field !== null && isStoredField(field.field)) ??
    dates[0];
  return picked?.key ?? null;
}

export function isTimedCalendarField(field: ListField | undefined): boolean {
  const own = field?.field;
  if (!own) return false;
  if (own.kind === "followUp" || own.kind === "reminder") return true;
  return own.kind === "date" && own.time === true && own.dayOnly !== true;
}

export function openingSort(fields: readonly ListField[]): ListSort | null {
  const marked = fields.find((field) => field.opensOn);
  if (marked?.opensOn) return { field: marked.key, direction: marked.opensOn };
  const title = fields.find((field) => field.title);
  return title ? { field: title.key, direction: "asc" } : null;
}
