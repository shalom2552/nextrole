import { type SQL, sql } from "drizzle-orm";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import type { Dependent, EntityRegistration } from "./registration.js";
import type { RelationLinkTable } from "./table.js";

export interface SweptLink {
  link: RelationLinkTable;
  target: string;
}

export interface Sweep {
  registration: EntityRegistration;
  links: readonly SweptLink[];
}

export type GoingTargets = (target: string) => SQL | null;

export function sweepsOf(entities: readonly EntityRegistration[], slug: string, dependents: readonly Dependent[]): Sweep[] {
  const going = new Set([slug, ...dependents.map(({ registration }) => registration.type.slug)]);
  return entities.flatMap((registration) => {
    const links = (registration.type.atLeastOne?.keys ?? []).flatMap((key) => {
      const field = registration.type.fields.find((candidate) => candidate.key === key);
      const link = registration.relationLinks.get(key);
      return field?.kind === "relation" && link ? [{ link, target: field.target }] : [];
    });
    return links.some(({ target }) => going.has(target)) ? [{ registration, links }] : [];
  });
}

export function linksTo(sweeps: readonly Sweep[], slug: string): PgTable[] {
  return sweeps.flatMap(({ links }) => links.filter(({ target }) => target === slug).map(({ link }) => link));
}

const named = (table: PgTable) => sql.identifier(getTableConfig(table).name);

export function sweepConditions({ registration, links }: Sweep, going: GoingTargets) {
  const record = sql`${named(registration.table)}.id`;
  const linked = (link: RelationLinkTable, where: SQL | null) => {
    const name = named(link);
    return sql`EXISTS (SELECT 1 FROM ${name} WHERE ${name}.record_id = ${record}${where ? sql` AND ${where}` : sql``})`;
  };
  const anyOf = (parts: SQL[]) => (parts.length > 0 ? sql`(${sql.join(parts, sql` OR `)})` : sql`false`);
  const targetIn = (link: RelationLinkTable, targets: SQL) => sql`${named(link)}.target_id IN ${targets}`;
  return {
    going: anyOf(
      links.flatMap(({ link, target }) => {
        const targets = going(target);
        return targets ? [linked(link, targetIn(link, targets))] : [];
      }),
    ),
    staying: anyOf(
      links.map(({ link, target }) => {
        const targets = going(target);
        return linked(link, targets && sql`NOT ${targetIn(link, targets)}`);
      }),
    ),
    unlinked: sql`NOT ${anyOf(links.map(({ link }) => linked(link, null)))}`,
  };
}
