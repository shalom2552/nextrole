import { type CustomFieldDefinition, type EntityRecord, type FieldDefinition, nameRanks, type RecordHit, resolveEntityType, searchTypeOf, seriesShapeOf, wordStartPattern } from "@nextrole/shared";
import { and, eq, ilike, isNotNull, isNull, not, or, type SQL, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { readDefinitions } from "../custom-fields/store.js";
import { kindPart, reminderKeys } from "../entities/kinds.js";
import type { EntityRegistration } from "../entities/registration.js";
import type { EntityStore } from "../entities/store.js";
import type { JournalDb } from "../journal/journal.js";
import { type ListsContext, optionSource } from "../option-lists/parts.js";

export const defaultLimit = 20;
export const maxLimit = 50;

interface SearchQuery {
  term: string;
  types: readonly string[];
  limit: number;
  offset: number;
}

export interface SearchStore {
  types: readonly string[];
  search: (db: JournalDb, query: SearchQuery) => Promise<RecordHit[]>;
}

interface EntityPart {
  registration: EntityRegistration;
  store: EntityStore;
}

export function likePattern(term: string, { prefix }: { prefix: boolean }) {
  const escaped = term.replace(/[\\%_]/g, "\\$&");
  return prefix ? `${escaped}%` : `%${escaped}%`;
}

export function createSearchStore(entities: readonly EntityPart[], { lists }: ListsContext): SearchStore {
  const searched = entities.filter(({ registration }) => searchTypeOf(registration.type.slug));
  const bySlug = new Map(searched.map((entity, position) => [entity.registration.type.slug, { ...entity, position }]));

  const parts = searched.map(({ registration }) => {
    const { type } = registration;
    const column = (key: string) => registration.table[key] as PgColumn;
    const title = registration.title();
    const others = type.searchable
      .filter((key) => key !== type.titleField)
      .map((key) => {
        const field = type.fields.find((candidate) => candidate.key === key) as FieldDefinition;
        const match = kindPart(field).match;
        if (!match) throw new Error(`${type.slug}.${key} is a ${field.kind} field, which cannot be searched`);
        return (pattern: string) => match(field, { tables: registration, lists }, pattern);
      });
    const { series } = type;
    const whole = series && and(isNull(column(series.link)), not(and(eq(column(series.routine), true), isNotNull(column(reminderKeys(seriesShapeOf(type).start).until))) as SQL));
    return { slug: type.slug, type, table: registration.table, title, others, whole };
  });

  function customMatches(part: (typeof parts)[number], definitions: readonly CustomFieldDefinition[]) {
    const resolved = resolveEntityType(part.type, definitions);
    return resolved.fields
      .filter((field) => field.custom !== null && resolved.searchable.includes(field.key))
      .map((field) => (pattern: string) => {
        const value = sql`${part.table.custom} -> ${field.key}::text`;
        if (field.kind === "singleOption" || field.kind === "multiOption") {
          const { table: options, scope } = optionSource(lists, field.list);
          const held = field.kind === "singleOption" ? sql`${options.id}::text = (${part.table.custom} ->> ${field.key}::text)` : sql`${value} ? (${options.id}::text)`;
          return sql`exists (select 1 from ${options} where ${and(held, scope, ilike(options.name, pattern))})`;
        }
        return sql`(${part.table.custom} ->> ${field.key}::text) ilike ${pattern}`;
      });
  }

  function rankedIds(term: string, slugs: readonly string[], definitions: readonly CustomFieldDefinition[]): SQL[] {
    const contains = likePattern(term, { prefix: false });
    const prefix = likePattern(term, { prefix: true });
    return parts
      .filter((part) => slugs.includes(part.slug))
      .map((part) => {
        const { slug, table, title, whole } = part;
        const others = [...part.others, ...customMatches(part, definitions)];
        const position = bySlug.get(slug)?.position ?? 0;
        const score = term
          ? sql`case when lower(${title}) = lower(${term}) then ${nameRanks.exact}::int when ${ilike(title, prefix)} then ${nameRanks.prefix}::int when ${title} ~* ${wordStartPattern(term)} then ${nameRanks.wordStart}::int when ${ilike(title, contains)} then ${nameRanks.contains}::int else ${nameRanks.otherField}::int end`
          : sql`${nameRanks.exact}::int`;
        const found = and(whole, term ? or(ilike(title, contains), ...others.map((match) => match(contains))) : undefined);
        const where = found ? sql` where ${found}` : sql``;
        return sql`(select ${slug}::text as type, ${position}::int as position, ${table.id} as id, ${table.archivedAt} is not null as archived, ${score} as rank, lower(${title}) as sort from ${table}${where})`;
      });
  }

  return {
    types: searched.map(({ registration }) => registration.type.slug),

    async search(db, { term, types, limit, offset }) {
      const selects = rankedIds(term, types, term ? await readDefinitions(db) : []);
      if (selects.length === 0) return [];
      const { rows } = await db.execute<{ type: string; id: string; rank: number }>(
        sql`${sql.join(selects, sql` union all `)} order by archived, rank, sort, position, id limit ${limit} offset ${offset}`,
      );
      const records = new Map<string, EntityRecord>();
      for (const slug of new Set(rows.map((row) => row.type))) {
        const found = bySlug.get(slug);
        if (!found) continue;
        const ids = rows.filter((row) => row.type === slug).map((row) => row.id);
        for (const record of await found.store.getMany(db, ids)) records.set(record.id, record);
      }
      return rows.flatMap((row) => {
        const record = records.get(row.id);
        return record ? [{ type: row.type, record, named: row.rank < nameRanks.otherField }] : [];
      });
    },
  };
}
