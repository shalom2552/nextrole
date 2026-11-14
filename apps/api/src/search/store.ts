import type { EntityRecord, FieldDefinition } from "@jobtracker/shared";
import { ilike, or, type SQL, sql } from "drizzle-orm";
import { kindPart } from "../entities/kinds.js";
import type { EntityRegistration, EntityStore } from "../entities/store.js";
import type { JournalDb } from "../journal/journal.js";
import type { ListsContext } from "../option-lists/parts.js";

export const defaultLimit = 20;
export const maxLimit = 50;

export interface SearchHit {
  type: string;
  record: EntityRecord;
}

export interface SearchQuery {
  term: string;
  types: readonly string[];
  limit: number;
}

export interface SearchStore {
  types: readonly string[];
  search: (db: JournalDb, query: SearchQuery) => Promise<SearchHit[]>;
}

export interface EntityPart {
  registration: EntityRegistration;
  store: EntityStore;
}

const rank = { exact: 0, prefix: 1, contains: 2, otherField: 3 };

function likePattern(term: string, { prefix }: { prefix: boolean }) {
  const escaped = term.replace(/[\\%_]/g, "\\$&");
  return prefix ? `${escaped}%` : `%${escaped}%`;
}

export function createSearchStore(entities: readonly EntityPart[], { lists }: ListsContext): SearchStore {
  const linkable = entities.filter(({ registration }) => registration.type.capabilities.linkable);
  const bySlug = new Map(linkable.map((entity, position) => [entity.registration.type.slug, { ...entity, position }]));

  const parts = linkable.map(({ registration }) => {
    const { type } = registration;
    const title = registration.table[type.titleField];
    if (!title) throw new Error(`${type.slug} has no column for its title field`);
    const others = type.searchable
      .filter((key) => key !== type.titleField)
      .map((key) => {
        const field = type.fields.find((candidate) => candidate.key === key) as FieldDefinition;
        const match = kindPart(field).match;
        if (!match) throw new Error(`${type.slug}.${key} is a ${field.kind} field, which cannot be searched`);
        return (pattern: string) => match(field, { tables: registration, lists }, pattern);
      });
    return { slug: type.slug, table: registration.table, title, others };
  });

  function rankedIds(term: string, slugs: readonly string[]): SQL[] {
    const contains = likePattern(term, { prefix: false });
    const prefix = likePattern(term, { prefix: true });
    return parts
      .filter((part) => slugs.includes(part.slug))
      .map(({ slug, table, title, others }) => {
        const position = bySlug.get(slug)?.position ?? 0;
        const score = term
          ? sql`case when lower(${title}) = lower(${term}) then ${rank.exact}::int when ${ilike(title, prefix)} then ${rank.prefix}::int when ${ilike(title, contains)} then ${rank.contains}::int else ${rank.otherField}::int end`
          : sql`${rank.exact}::int`;
        const where = term ? sql` where ${or(ilike(title, contains), ...others.map((match) => match(contains)))}` : sql``;
        return sql`(select ${slug}::text as type, ${position}::int as position, ${table.id} as id, ${score} as rank, lower(${title}) as sort from ${table}${where})`;
      });
  }

  return {
    types: linkable.map(({ registration }) => registration.type.slug),

    async search(db, { term, types, limit }) {
      const selects = rankedIds(term, types);
      if (selects.length === 0) return [];
      const { rows } = await db.execute<{ type: string; id: string }>(
        sql`${sql.join(selects, sql` union all `)} order by rank, sort, position, id limit ${limit}`,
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
        return record ? [{ type: row.type, record }] : [];
      });
    },
  };
}
