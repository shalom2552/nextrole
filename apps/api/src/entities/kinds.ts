import {
  type DeclaredFieldKind,
  type FieldDefinition,
  type FieldOfKind,
  type DayTime,
  everyMax,
  type FollowUp,
  fixedListOf,
  type Reminder,
  repeats,
  isStoredField,
  type RichText,
  type Salary,
  salaryPeriods,
} from "@nextrole/shared";
import { ilike, type SQL, sql } from "drizzle-orm";
import { boolean, check, date, doublePrecision, type PgColumn, type PgColumnBuilderBase, smallint, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { oneOf, snakeCase } from "../db/columns.js";
import { builtInOptions, type ListsContext } from "../option-lists/parts.js";
import { richTextColumns, richTextTextKey, richTextValues } from "../rich-text/columns.js";
import type { EntityTables, EntityTablesOf } from "./table.js";

export type Row = Record<string, unknown>;

interface KindContext extends ListsContext {
  required: boolean;
  records: EntityTablesOf;
}

interface MatchContext extends ListsContext {
  tables: EntityTables;
}

type Match<K extends DeclaredFieldKind> = (field: FieldOfKind<K>, context: MatchContext, pattern: string) => SQL;

interface KindPart<K extends DeclaredFieldKind> {
  columns: (field: FieldOfKind<K>, context: KindContext) => Record<string, PgColumnBuilderBase>;
  write: (field: FieldOfKind<K>, value: unknown) => Row;
  read: (field: FieldOfKind<K>, row: Row) => unknown;
  match: Match<K> | null;
  checks?: (field: FieldOfKind<K>, tableName: string, columns: Record<string, PgColumn>) => ReturnType<typeof check>[];
  spread?: true;
}

const keyed = (field: FieldDefinition, column: PgColumnBuilderBase & { notNull: () => PgColumnBuilderBase }, required: boolean) => ({
  [field.key]: required ? column.notNull() : column,
});

const salaryKeys = (field: FieldDefinition) => ({ amount: `${field.key}Amount`, period: `${field.key}Period` });

export const dayTimeKeys = (field: FieldDefinition) => ({ at: `${field.key}At`, timed: `${field.key}Timed` });

const followUpKeys = (field: FieldDefinition) => ({ ...dayTimeKeys(field), note: `${field.key}Note` });

export const reminderKeys = (field: FieldDefinition) => ({
  ...dayTimeKeys(field),
  repeat: `${field.key}Repeat`,
  days: `${field.key}Days`,
  anchor: `${field.key}Anchor`,
  until: `${field.key}Until`,
  every: `${field.key}Every`,
});

const dayTimeColumns = (field: FieldDefinition) => ({
  [dayTimeKeys(field).at]: timestamp(`${snakeCase(field.key)}_at`, { withTimezone: true, mode: "date" }),
  [dayTimeKeys(field).timed]: boolean(`${snakeCase(field.key)}_timed`),
});

const writeDayTime = (field: FieldDefinition, value: DayTime | null) => ({
  [dayTimeKeys(field).at]: value ? new Date(value.at) : null,
  [dayTimeKeys(field).timed]: value?.timed ?? null,
});

function readDayTimeRow(field: FieldDefinition, row: Row): DayTime | null {
  const keys = dayTimeKeys(field);
  const at = row[keys.at];
  return at instanceof Date ? { at: at.toISOString(), timed: row[keys.timed] as boolean } : null;
}

function column(tables: EntityTables, key: string): PgColumn {
  const found = tables.table[key];
  if (!found) throw new Error(`no column for ${key}`);
  return found;
}

const plainText: KindPart<"text" | "longText" | "url" | "email" | "phone"> = {
  columns: (field, { required }) => {
    const column = text(snakeCase(field.key));
    return keyed(field, column, required);
  },
  write: (field, value) => ({ [field.key]: value }),
  read: (field, row) => row[field.key] ?? null,
  match: (field, { tables }, pattern) => ilike(column(tables, field.key), pattern),
};

const asIs: Pick<KindPart<DeclaredFieldKind>, "write" | "read"> = {
  write: (field, value) => ({ [field.key]: value }),
  read: (field, row) => row[field.key] ?? null,
};

const kindParts: { [K in DeclaredFieldKind]: KindPart<K> } = {
  text: plainText,
  longText: plainText,
  url: plainText,
  email: plainText,
  phone: plainText,
  richText: {
    columns: (field) => richTextColumns(field.key),
    write: (field, value) => richTextValues(field.key, value as RichText | null),
    read: (field, row) => row[field.key] ?? null,
    match: (field, { tables }, pattern) => ilike(column(tables, richTextTextKey(field.key)), pattern),
  },
  number: {
    columns: (field, { required }) => {
      const column = doublePrecision(snakeCase(field.key));
      return keyed(field, column, required);
    },
    ...asIs,
    match: null,
  },
  date: {
    columns: (field, { required }) => {
      const column = field.time ? timestamp(snakeCase(field.key), { withTimezone: true, mode: "date" }) : date(snakeCase(field.key), { mode: "string" });
      return keyed(field, column, required);
    },
    write: (field, value) => ({ [field.key]: field.time && typeof value === "string" ? new Date(value) : value }),
    read: (field, row) => {
      const value = row[field.key] ?? null;
      return value instanceof Date ? value.toISOString() : value;
    },
    match: null,
  },
  checkbox: { columns: (field) => ({ [field.key]: boolean(snakeCase(field.key)).notNull().default(false) }), ...asIs, match: null },
  singleOption: {
    columns: (field, { lists, required }) => {
      const column = uuid(`${snakeCase(field.key)}_id`).references(() => builtInOptions(lists, field.list).id);
      return keyed(field, column, required);
    },
    ...asIs,
    match: (field, { tables, lists }, pattern) => {
      const options = builtInOptions(lists, field.list);
      return sql`${column(tables, field.key)} in (select ${options.id} from ${options} where ${ilike(options.name, pattern)})`;
    },
  },
  multiOption: {
    columns: () => ({}),
    write: () => ({}),
    read: (field, row) => row[field.key] ?? [],
    match: (field, { tables, lists }, pattern) => {
      const link = tables.link(field.key);
      const options = builtInOptions(lists, field.list);
      return sql`exists (select 1 from ${link} join ${options} on ${options.id} = ${link.optionId} where ${link.recordId} = ${tables.table.id} and ${ilike(options.name, pattern)})`;
    },
  },
  relation: {
    columns: (field, { required, records }) => {
      if (field.several) return {};
      const column = uuid(`${snakeCase(field.key)}_id`).references(() => records(field.target).table.id, {
        onDelete: required || field.cascade ? "cascade" : "set null",
      });
      return keyed(field, column, required);
    },
    write: asIs.write,
    read: (field, row) => row[field.key] ?? (field.several ? [] : null),
    match: null,
  },
  recordLinks: {
    columns: () => ({}),
    write: () => ({}),
    read: (field, row) => row[field.key] ?? [],
    match: null,
  },
  salary: {
    spread: true,
    columns: (field) => ({
      [salaryKeys(field).amount]: doublePrecision(`${snakeCase(field.key)}_amount`),
      [salaryKeys(field).period]: text(`${snakeCase(field.key)}_period`),
    }),
    write: (field, value) => {
      const salary = value as Salary | null;
      return { [salaryKeys(field).amount]: salary?.amount ?? null, [salaryKeys(field).period]: salary?.period ?? null };
    },
    read: (field, row) => {
      const amount = row[salaryKeys(field).amount];
      return amount === null || amount === undefined ? null : { amount, period: row[salaryKeys(field).period] };
    },
    match: null,
    checks: (field, tableName, columns) => {
      const amount = columns[salaryKeys(field).amount] as PgColumn;
      const period = columns[salaryKeys(field).period] as PgColumn;
      return [
        oneOf(
          tableName,
          period,
          salaryPeriods.values.map((entry) => entry.value),
        ),
        check(`${tableName}_${snakeCase(field.key)}_pair`, sql`(${amount} IS NULL) = (${period} IS NULL)`),
      ];
    },
  },
  followUp: {
    spread: true,
    columns: (field) => ({ ...dayTimeColumns(field), [followUpKeys(field).note]: text(`${snakeCase(field.key)}_note`) }),
    write: (field, value) => {
      const followUp = value as FollowUp | null;
      return { ...writeDayTime(field, followUp), [followUpKeys(field).note]: followUp?.note ?? null };
    },
    read: (field, row) => {
      const when = readDayTimeRow(field, row);
      return when && { ...when, note: row[followUpKeys(field).note] ?? null };
    },
    match: null,
    checks: (field, tableName, columns) => {
      const keys = followUpKeys(field);
      const [at, timed, note] = [columns[keys.at], columns[keys.timed], columns[keys.note]] as PgColumn[];
      return [check(`${tableName}_${snakeCase(field.key)}_date`, sql`CASE WHEN ${at} IS NULL THEN ${timed} IS NULL AND ${note} IS NULL ELSE ${timed} IS NOT NULL END`)];
    },
  },
  reminder: {
    spread: true,
    columns: (field) => ({
      ...dayTimeColumns(field),
      [reminderKeys(field).repeat]: text(`${snakeCase(field.key)}_repeat`),
      [reminderKeys(field).days]: smallint(`${snakeCase(field.key)}_days`)
        .array()
        .notNull()
        .default(sql`'{}'`),
      [reminderKeys(field).anchor]: smallint(`${snakeCase(field.key)}_anchor`),
      [reminderKeys(field).until]: date(`${snakeCase(field.key)}_until`, { mode: "string" }),
      [reminderKeys(field).every]: smallint(`${snakeCase(field.key)}_every`),
    }),
    write: (field, value) => {
      const reminder = value as Reminder | null;
      const keys = reminderKeys(field);
      return {
        ...writeDayTime(field, reminder),
        [keys.repeat]: reminder?.repeat ?? null,
        [keys.days]: reminder?.days ?? [],
        [keys.anchor]: reminder?.anchor ?? null,
        [keys.until]: reminder?.until ?? null,
        [keys.every]: reminder ? (reminder.every ?? 1) : null,
      };
    },
    read: (field, row) => {
      const when = readDayTimeRow(field, row);
      const keys = reminderKeys(field);
      const [until, every] = [row[keys.until], row[keys.every]];
      return (
        when && {
          ...when,
          repeat: row[keys.repeat],
          days: row[keys.days],
          anchor: row[keys.anchor] ?? null,
          ...(typeof until === "string" && { until }),
          ...(typeof every === "number" && every > 1 && { every }),
        }
      );
    },
    match: null,
    checks: (field, tableName, columns) => {
      const keys = reminderKeys(field);
      const [at, timed, repeat, days, anchor, until, every] = [keys.at, keys.timed, keys.repeat, keys.days, keys.anchor, keys.until, keys.every].map((key) => columns[key]) as [
        PgColumn,
        PgColumn,
        PgColumn,
        PgColumn,
        PgColumn,
        PgColumn,
        PgColumn,
      ];
      const name = `${tableName}_${snakeCase(field.key)}`;
      return [
        check(
          `${name}_date`,
          sql`CASE WHEN ${at} IS NULL THEN ${timed} IS NULL AND ${repeat} IS NULL AND ${anchor} IS NULL AND cardinality(${days}) = 0 ELSE ${timed} IS NOT NULL AND ${repeat} IS NOT NULL END`,
        ),
        oneOf(
          tableName,
          repeat,
          repeats.values.map((entry) => entry.value),
        ),
        check(`${name}_days_known`, sql`${days} <@ '{0,1,2,3,4,5,6}'::smallint[] AND (${repeat} = 'weekly' OR cardinality(${days}) = 0)`),
        check(`${name}_anchor_known`, sql`${anchor} IS NULL OR (${repeat} = 'monthly' AND ${anchor} BETWEEN 1 AND 31)`),
        check(`${name}_until_known`, sql`${until} IS NULL OR (${repeat} IS NOT NULL AND ${repeat} <> 'never')`),
        check(`${name}_every_known`, sql`${every} IS NULL OR (${at} IS NOT NULL AND ${every} BETWEEN 1 AND ${sql.raw(String(everyMax))})`),
      ];
    },
  },
  fixedOption: {
    columns: (field, { required }) => {
      const column = text(snakeCase(field.key));
      return keyed(field, column, required);
    },
    ...asIs,
    match: null,
    checks: (field, tableName, columns) => [
      oneOf(
        tableName,
        columns[field.key] as PgColumn,
        fixedListOf(field.fixedList).values.map((entry) => entry.value),
      ),
    ],
  },
};

export function hasColumn(field: FieldDefinition): boolean {
  return isStoredField(field) && field.kind !== "multiOption" && field.kind !== "recordLinks" && !(field.kind === "relation" && field.several);
}

export function keyColumn(field: FieldDefinition): boolean {
  return hasColumn(field) && !kindPart(field).spread;
}

export function kindPart(field: FieldDefinition): KindPart<DeclaredFieldKind> {
  return kindParts[field.kind] as KindPart<DeclaredFieldKind>;
}
